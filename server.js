// 1. Load environment variables from .env file
require('dotenv').config();

// 2. Import necessary packages
const express = require('express');
const multer = require('multer'); // For handling file uploads
const path = require('path');
const fs = require('fs');

// 3. Import your service modules
const { answerQuestion } = require('./services/ragService');
const DocumentProcessor = require('./services/documentProcessor');
const EmbeddingService = require('./services/embeddingService');
const { getSupabaseClient } = require('./services/supabaseClient');

// 4. Initialize Express app
const app = express();
app.use(express.json());

// Store upload progress
const uploadProgress = {};

// 5. Configure Multer for file uploads
const upload = multer({ dest: 'uploads/' }); // 'uploads/' is the temporary folder
const port = 3000;

// =================================================================
// ENDPOINT 1: Upload and Process a Document
// =================================================================
app.post('/upload-document', upload.single('document'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded.' });
    }

    const { embeddingProvider, embeddingModel } = req.body;
    if (!embeddingProvider || !embeddingModel) {
        return res.status(400).json({ error: 'Embedding provider and model must be specified.' });
    }

    try {
        console.log(`[Server] Starting to process file: ${req.file.originalname}`);

        // Create a unique upload ID
        const uploadId = Date.now().toString();
        uploadProgress[uploadId] = { total: 0, processed: 0 };

        // 1. Process the document into text chunks
        const chunks = await DocumentProcessor.processDocument(req.file.path, req.file.originalname);
        
        // Update total chunks count
        uploadProgress[uploadId].total = chunks.length;
        
        // Clean up the temporary file from the 'uploads' folder
        fs.unlinkSync(req.file.path);

        // *** CRITICAL FIX: Get the API key from environment variables ***
        const embeddingApiKey = process.env[`${embeddingProvider.toUpperCase()}_API_KEY`];
        if (!embeddingApiKey) {
            return res.status(500).json({ error: `API key for ${embeddingProvider} is not configured.` });
        }

        const supabase = getSupabaseClient();
        let processedCount = 0;

        // 2. Process chunks one by one in a loop
        for (const chunk of chunks) {
            console.log(`[Server] Processing chunk ${processedCount + 1} of ${chunks.length}...`);

            // *** CRITICAL FIX: Pass the API key to the service ***
            const embedding = await EmbeddingService.generateEmbedding(chunk, embeddingProvider, embeddingModel, embeddingApiKey);

            // We can keep a small delay to be polite to the API
            await new Promise(resolve => setTimeout(resolve, 1000)); // 1 second delay

            // Insert the single chunk and its embedding into the database immediately
            const { error } = await supabase.from('documents').insert({
                name: req.file.originalname,
                content: chunk,
                embedding: embedding,
                metadata: { source: req.file.originalname }
            });

            if (error) {
                console.error(`[Server] Failed to insert chunk: ${error.message}`);
            } else {
                processedCount++;
                
                // Update progress
                const progress = Math.round((processedCount / chunks.length) * 100);
                uploadProgress[uploadId].processed = processedCount;
            }
        }

        // Clean up
        delete uploadProgress[uploadId];
        
        // FIXED: Removed res.end() before res.json()
        res.json({ message: `Successfully processed and stored ${processedCount} out of ${chunks.length} chunks from ${req.file.originalname}.` });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

// =================================================================
// ENDPOINT 2: List Documents
// =================================================================
app.get('/list-documents', async (req, res) => {
    try {
        const supabase = getSupabaseClient();
        const { data: documents, error } = await supabase
            .from('documents')
            .select('name, created_at')
            .order('created_at', { ascending: false });
            
        if (error) {
            throw new Error(`Failed to fetch documents: ${error.message}`);
        }
        
        // Group by document name to avoid duplicates
        const uniqueDocuments = documents.reduce((acc, doc) => {
            if (!acc[doc.name]) {
                acc[doc.name] = {
                    name: doc.name,
                    uploadDate: doc.created_at
                };
            }
            return acc;
        }, {});
        
        res.json({ documents: Object.values(uniqueDocuments) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

// =================================================================
// ENDPOINT 3: Delete Document
// =================================================================
app.delete('/delete-document/:documentName', async (req, res) => {
    try {
        const { documentName } = req.params;
        const supabase = getSupabaseClient();
        
        const { error } = await supabase
            .from('documents')
            .delete()
            .eq('name', documentName);
            
        if (error) {
            throw new Error(`Failed to delete document: ${error.message}`);
        }
        
        res.json({ message: `Document "${documentName}" deleted successfully.` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

// =================================================================
// ENDPOINT 4: Get Upload Progress
// =================================================================
app.get('/upload-progress/:uploadId', (req, res) => {
    const { uploadId } = req.params;
    const progress = uploadProgress[uploadId];
    
    if (!progress) {
        return res.status(404).json({ error: 'Upload not found' });
    }
    
    res.json({ 
        progress: Math.round((progress.processed / progress.total) * 100) 
    });
});

// =================================================================
// ENDPOINT 5: Ask a Question (RAG)
// =================================================================
app.post('/ask-question', async (req, res) => {
    const { question, llmProvider, llmModel, embeddingProvider, embeddingModel } = req.body;

    if (!question || !llmProvider || !llmModel || !embeddingProvider || !embeddingModel) {
        return res.status(400).json({ error: 'Missing required parameters.' });
    }

    try {
        // Get the correct API key from the environment variables based on the chosen provider
        const llmApiKey = process.env[`${llmProvider.toUpperCase()}_API_KEY`];

        const answer = await answerQuestion(
            question,
            llmProvider,
            llmModel,
            llmApiKey,
            embeddingProvider,
            embeddingModel
        );

        res.json({ answer });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to process the question.' });
    }
});

// =================================================================
// ERROR HANDLING MIDDLEWARE
// =================================================================
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({
        error: err.message || 'Internal server error',
        details: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
});

// =================================================================
// START THE SERVER
// =================================================================
app.listen(port, async () => {
    console.log(`QueryKitty backend server listening at http://localhost:${port}`);

    // Quick connectivity check so config/network problems are obvious immediately,
    // instead of only surfacing later as a cryptic "fetch failed" on first request.
    try {
        const supabase = getSupabaseClient();
        const { error } = await supabase.from('documents').select('name', { count: 'exact', head: true });
        if (error) {
            console.warn('[Startup] Could not reach Supabase:', error.message || error.code || JSON.stringify(error));
            console.warn('[Startup] Check that SUPABASE_URL/SUPABASE_KEY in .env are correct and that the Supabase project is not paused (free-tier projects auto-pause after inactivity - resume it from the Supabase dashboard).');
        } else {
            console.log('[Startup] Supabase connection OK.');
        }
    } catch (err) {
        console.warn('[Startup] Could not reach Supabase:', err.message);
        console.warn('[Startup] This usually means SUPABASE_URL is unreachable (project paused/deleted, no internet, or a firewall/proxy is blocking the request).');
    }
});