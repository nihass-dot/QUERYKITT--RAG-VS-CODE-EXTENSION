const { getSupabaseClient } = require('./supabaseClient');
const EmbeddingService = require('./embeddingService');
const LLMService = require('./llmService');

async function answerQuestion(question, llmProvider, llmModel, llmApiKey, embeddingProvider, embeddingModel) {
    console.log(`[RAG Service] Received question: "${question}"`);
    try {
        // *** CRITICAL FIX: Get the embedding API key from the environment ***
        const embeddingApiKey = process.env[`${embeddingProvider.toUpperCase()}_API_KEY`];
        if (!embeddingApiKey) {
            throw new Error(`API key for ${embeddingProvider} is not configured in the .env file.`);
        }

        // Generate embedding for the question, passing the correct API key
        const questionEmbedding = await EmbeddingService.generateEmbedding(question, embeddingProvider, embeddingModel, embeddingApiKey, 'RETRIEVAL_QUERY');

        const supabase = getSupabaseClient();
        const { data: documents, error } = await supabase.rpc('match_documents', { query_embedding: questionEmbedding, match_threshold: 0.0, match_count: 5 });
        if (error) throw new Error(`Supabase query failed: ${error.message}`);
        if (!documents || documents.length === 0) return "I couldn't find any relevant information in your documents to answer that question.";
        const context = documents.map(doc => doc.content).join('\n\n');
        console.log(`[RAG Service] Found ${documents.length} relevant document chunks.`);
        const answer = await LLMService.generateAnswer(question, context, llmProvider, llmModel, llmApiKey);
        return answer;
    } catch (error) {
        console.error(`[RAG Service] Error: ${error.message}`);
        throw error;
    }
}
module.exports = { answerQuestion };