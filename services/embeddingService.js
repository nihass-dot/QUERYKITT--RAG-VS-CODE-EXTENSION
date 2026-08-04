const axios = require('axios');

class EmbeddingService {
    static async generateEmbedding(text, provider, model, apiKey, taskType = 'RETRIEVAL_DOCUMENT') {
        try {
            switch (provider) {
                case 'nomic': return await this.generateNomicEmbedding(text, model, apiKey);
                case 'openai': return await this.generateOpenAIEmbedding(text, model, apiKey);
                case 'gemini': return await this.generateGeminiEmbedding(text, model, apiKey, taskType); // Added Gemini
                default: throw new Error(`Unsupported embedding provider: ${provider}`);
            }
        } catch (error) {
            throw new Error(`Error generating embedding: ${EmbeddingService._describeAxiosError(error)}`);
        }
    }

    // Surface the actual API error body (provider error message/status) instead of
    // just the generic axios "Request failed with status code XXX" message, which
    // hides the real cause (bad model name, disabled API, invalid key, etc.)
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

    
    static async generateNomicEmbedding(text, model, apiKey) {
        if (!apiKey) throw new Error('Nomic API key is required');
        const response = await axios.post('https://api.nomic.ai/v1/embedding/text', {
            model: model,
            texts: [text]
        }, {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            }
        });
        return response.data.embeddings[0];
    }

    static async generateOpenAIEmbedding(text, model, apiKey) {
        if (!apiKey) throw new Error('OpenAI API key is required');
        const response = await axios.post('https://api.openai.com/v1/embeddings', {
            model: model,
            input: text
        }, {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            }
        });
        return response.data.data[0].embedding;
    }

    // *** GEMINI EMBEDDINGS ***
    // NOTE: Google retired `text-embedding-004` (shut down Jan 14, 2026).
    // The replacement is `gemini-embedding-001`, which defaults to 3072-dim
    // output. We request outputDimensionality: 768 so it matches the existing
    // Supabase `vector(768)` column/schema without needing a DB migration.
    static async generateGeminiEmbedding(text, model, apiKey, taskType = 'RETRIEVAL_DOCUMENT') {
        if (!apiKey) throw new Error('Gemini API key is required');
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${apiKey}`,
            {
                content: { parts: [{ text: text }] },
                // NOTE: the v1beta REST endpoint for embedContent only honors these
                // flat (though "deprecated" in the docs) fields today - the newer
                // nested `embedContentConfig` object is silently ignored by this
                // endpoint version, which is why outputDimensionality wasn't taking
                // effect. Keep these flat until v1beta actually supports the nested form.
                taskType: taskType,
                outputDimensionality: 768
            },
            {
                headers: { 'Content-Type': 'application/json' }
            }
        );
        // The embedding vector is in the `values` property
        const values = response.data.embedding.values;

        // Defensive check: if the API ever ignores outputDimensionality again
        // (or Google changes behavior), fail loudly instead of writing mismatched
        // vectors into Supabase's fixed-width vector(768) column.
        if (values.length !== 768) {
            throw new Error(
                `Gemini returned a ${values.length}-dimension embedding but this app is configured for 768 ` +
                `(to match the Supabase vector(768) column). The outputDimensionality request param was not honored.`
            );
        }

        return values;
    }
}

module.exports = EmbeddingService;