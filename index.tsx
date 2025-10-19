/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { GoogleGenAI, Type } from "@google/genai";

const form = document.getElementById('nutrition-form') as HTMLFormElement;
const input = document.getElementById('food-input') as HTMLTextAreaElement;
const submitButton = document.getElementById('submit-button') as HTMLButtonElement;
const resultsContainer = document.getElementById('results-container') as HTMLDivElement;

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const nutritionSchema = {
  type: Type.OBJECT,
  properties: {
    error: { type: Type.STRING, description: "Error message if the food/recipe is not found or the query is invalid.", nullable: true },
    foodItem: { type: Type.STRING, description: "The name of the food item or recipe identified.", nullable: true },
    servingSize: { type: Type.STRING, description: "The serving size for the nutritional data (e.g., '1 cup' or 'Entire Recipe').", nullable: true },
    calories: { type: Type.NUMBER, description: "Total calories in kcal.", nullable: true },
    protein: { type: Type.NUMBER, description: "Grams of protein.", nullable: true },
    carbohydrates: {
      type: Type.OBJECT,
      description: "Details about carbohydrates.",
      nullable: true,
      properties: {
        total: { type: Type.NUMBER, description: "Total grams of carbohydrates." },
        fiber: { type: Type.NUMBER, description: "Grams of dietary fiber.", nullable: true },
        sugars: { type: Type.NUMBER, description: "Grams of sugar.", nullable: true },
      },
    },
    fat: {
      type: Type.OBJECT,
      description: "Details about fats.",
      nullable: true,
      properties: {
        total: { type: Type.NUMBER, description: "Total grams of fat." },
        saturated: { type: Type.NUMBER, description: "Grams of saturated fat.", nullable: true },
        trans: { type: Type.NUMBER, description: "Grams of trans fat.", nullable: true },
      },
    },
    vitaminsAndMinerals: {
        type: Type.ARRAY,
        description: "List of key vitamins and minerals and their amounts.",
        nullable: true,
        items: {
            type: Type.OBJECT,
            properties: {
                name: { type: Type.STRING, description: "Name of the vitamin or mineral." },
                amount: { type: Type.STRING, description: "Amount with units (e.g., mg, mcg)." },
            }
        }
    },
    diabetesInsight: { type: Type.STRING, description: "Advice and analysis for diabetic individuals, including notes on glycemic index or load if applicable.", nullable: true },
    gutInsight: { type: Type.STRING, description: "Analysis of the food's impact on gut health, mentioning things like fiber content, prebiotics, or potential irritants.", nullable: true },
    healthInsight: { type: Type.STRING, description: "General health benefits and considerations, such as antioxidant properties, impact on heart health, etc.", nullable: true },
  },
};

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const foodQuery = input.value.trim();
    if (!foodQuery) return;

    const insightCheckboxes = document.querySelectorAll('input[name="insights"]:checked') as NodeListOf<HTMLInputElement>;
    const requestedInsights = Array.from(insightCheckboxes).map(cb => cb.value);

    let prompt = `Analyze the following text. Determine if it's a single food item or a recipe.

If it's a single food item, provide its nutritional information.

If it's a recipe, analyze all ingredients and provide a consolidated nutritional breakdown for the entire dish. Use the recipe's title as the 'foodItem', or generate a suitable name if one isn't provided. The 'servingSize' should be 'Entire Recipe'.

Here is the user's input: "${foodQuery}"`;

    if (requestedInsights.length > 0) {
        prompt += `\n\nAlso provide the following tailored insights for the entire dish/item:`;
        if (requestedInsights.includes('diabetes')) {
            prompt += `\n- Diabetes Friendliness: Analyze its suitability for a diabetic diet, considering sugar content, fiber, and glycemic index. Populate the 'diabetesInsight' field with a concise paragraph.`;
        }
        if (requestedInsights.includes('gut')) {
            prompt += `\n- Gut Friendliness: Analyze its impact on gut health (e.g., fiber, prebiotics, potential irritants). Populate the 'gutInsight' field with a concise paragraph.`;
        }
        if (requestedInsights.includes('health')) {
            prompt += `\n- General Health Insights: Provide overall health benefits and considerations (e.g., heart health, antioxidants). Populate the 'healthInsight' field with a concise paragraph.`;
        }
    }

    setLoading(true);

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: 'application/json',
                responseSchema: nutritionSchema,
                systemInstruction: "You are a helpful nutrition assistant. Your task is to analyze user input, which can be either a single food item or a full recipe. First, determine the type of input. If it is a single food, provide a detailed nutritional breakdown. If it is a recipe, calculate the consolidated nutritional information for the entire dish. Populate the JSON according to the provided schema. If the user requests specific health insights, populate the corresponding fields in the JSON. If the query is not a food item or is an invalid/unclear recipe, respond with a clear error message in the 'error' field.",
            },
        });

        const nutritionData = JSON.parse(response.text);
        displayResults(nutritionData);

    } catch (error) {
        console.error(error);
        displayError('An unexpected error occurred. Please try again.');
    } finally {
        setLoading(false);
    }
});


function setLoading(isLoading: boolean) {
    if (isLoading) {
        resultsContainer.innerHTML = '<div class="loader"></div>';
        submitButton.disabled = true;
        submitButton.textContent = 'Analyzing...';
    } else {
        submitButton.disabled = false;
        submitButton.textContent = 'Get Nutrition Facts';
    }
}

function displayResults(data: any) {
    resultsContainer.innerHTML = '';
    if (data.error || !data.foodItem) {
        displayError(data.error || "Sorry, I couldn't find nutritional information for that item.");
        return;
    }

    const card = document.createElement('div');
    card.className = 'results-card';
    
    let html = `
        <h2>${data.foodItem}</h2>
        <p class="serving-size">Serving Size: ${data.servingSize || 'N/A'}</p>
        <div class="calories">
            <strong>Calories</strong>
            <span>${data.calories ?? 'N/A'}</span>
        </div>
        <table>
    `;

    if (data.protein !== undefined) html += `<tr><td><strong>Protein</strong></td><td>${data.protein}g</td></tr>`;
    
    if (data.fat) {
        html += `<tr><td><strong>Total Fat</strong></td><td>${data.fat.total ?? 0}g</td></tr>`;
        if (data.fat.saturated !== undefined) html += `<tr><td class="sub-item">Saturated Fat</td><td>${data.fat.saturated}g</td></tr>`;
        if (data.fat.trans !== undefined) html += `<tr><td class="sub-item">Trans Fat</td><td>${data.fat.trans}g</td></tr>`;
    }
    
    if (data.carbohydrates) {
        html += `<tr><td><strong>Total Carbohydrates</strong></td><td>${data.carbohydrates.total ?? 0}g</td></tr>`;
        if (data.carbohydrates.fiber !== undefined) html += `<tr><td class="sub-item">Dietary Fiber</td><td>${data.carbohydrates.fiber}g</td></tr>`;
        if (data.carbohydrates.sugars !== undefined) html += `<tr><td class="sub-item">Total Sugars</td><td>${data.carbohydrates.sugars}g</td></tr>`;
    }

    html += '</table>';

    if (data.vitaminsAndMinerals && data.vitaminsAndMinerals.length > 0) {
        html += '<h3>Vitamins & Minerals</h3><table>';
        data.vitaminsAndMinerals.forEach((item: { name: string, amount: string }) => {
            html += `<tr><td>${item.name}</td><td>${item.amount}</td></tr>`;
        });
        html += '</table>';
    }

    if (data.diabetesInsight) {
        html += `
            <div class="insight-section">
                <h3>🩸 Diabetes Friendliness</h3>
                <p>${data.diabetesInsight}</p>
            </div>
        `;
    }
    if (data.gutInsight) {
        html += `
            <div class="insight-section">
                <h3>🌿 Gut Friendliness</h3>
                <p>${data.gutInsight}</p>
            </div>
        `;
    }
    if (data.healthInsight) {
        html += `
            <div class="insight-section">
                <h3>❤️ General Health Insights</h3>
                <p>${data.healthInsight}</p>
            </div>
        `;
    }
    
    card.innerHTML = html;
    resultsContainer.appendChild(card);
}

function displayError(message: string) {
    resultsContainer.innerHTML = `<div class="error-message">${message}</div>`;
}