// services/llmservice.js
const axios = require('axios');

class LLMService {
    static async generateAnswer(question, context, provider, model, apiKey) {
        const prompt = `You are a helpful assistant. Answer the following question based only on the provided context. If the context doesn't contain the answer, say "I don't have enough information to answer that question."\n\nContext:\n${context}\n\nQuestion: ${question}`;
        try {
            switch (provider) {
                case 'gemini': return await this.generateGeminiAnswer(prompt, model, apiKey);
                case 'groq': return await this.generateGroqAnswer(prompt, model, apiKey);
                case 'openai': return await this.generateOpenAIAnswer(prompt, model, apiKey);
                default: throw new Error(`Unsupported LLM provider: ${provider}`);
            }
        } catch (error) {
            throw new Error(`Error generating answer from LLM: ${LLMService._describeAxiosError(error)}`);
        }
    }

    // Surface the actual API error body instead of the generic axios message
    static _describeAxiosError(error) {
        if (error.response) {
            const status = error.response.status;
            const data = error.response.data;
            const providerMessage =
                (data && (data.error?.message || data.error || data.message)) ||
                (typeof data === 'string' ? data : JSON.stringify(data));
            return `HTTP ${status} - ${providerMessage}`;
        }
        if (error.request) {
            return `No response received from provider (network/timeout issue): ${error.message}`;
        }
        return error.message;
    }
    static async generateGeminiAnswer(prompt, model, apiKey) {
        const response = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, { contents: [{ parts: [{ text: prompt }] }], }, { headers: { 'Content-Type': 'application/json' } });
        return response.data.candidates[0].content.parts[0].text;
    }
    static async generateGroqAnswer(prompt, model, apiKey) {
        const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', { model: model, messages: [{ role: 'user', content: prompt }] }, { headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' } });
        return response.data.choices[0].message.content;
    }
    static async generateOpenAIAnswer(prompt, model, apiKey) {
        const response = await axios.post('https://api.openai.com/v1/chat/completions', { model: model, messages: [{ role: 'user', content: prompt }] }, { headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' } });
        return response.data.choices[0].message.content;
    }
}
module.exports = LLMService;