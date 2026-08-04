const fs = require('fs');
const path = require('path');
const readline = require('readline'); // We'll use Node's built-in readline for streaming
const pdf = require('pdf-parse');
const mammoth = require('mammoth');

class DocumentProcessor {
    static async processDocument(filePath, originalName) {
        const ext = path.extname(originalName).toLowerCase();
        try {
            switch (ext) {
                case '.pdf':
                    return await this.processPdf(filePath);
                case '.txt':
                    // For .txt files, we will use a streaming approach
                    return await this.processTxtStream(filePath);
                case '.docx':
                    return await this.processDocx(filePath);
                default:
                    throw new Error(`Unsupported file type: ${ext}`);
            }
        } catch (error) {
            throw new Error(`Error processing document: ${error.message}`);
        }
    }

    // --- Memory-efficient streaming for TXT files ---
    static async processTxtStream(filePath) {
        const chunks = [];
        const CHUNK_SIZE = 1000; // Same as before
        const OVERLAP = 200;     // Same as before

        // Create a readable stream
        const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
        const rl = readline.createInterface({
            input: fileStream,
            crlfDelay: Infinity // Handle all line-ending types
        });

        let buffer = '';
        for await (const line of rl) {
            buffer += line + '\n'; // Add the line and a newline character

            // If the buffer is big enough, create a chunk
            while (buffer.length >= CHUNK_SIZE) {
                chunks.push(buffer.substring(0, CHUNK_SIZE));
                // Keep the overlap for the next chunk
                buffer = buffer.substring(CHUNK_SIZE - OVERLAP);
            }
        }

        // Add any remaining text in the buffer as the last chunk
        if (buffer.length > 0) {
            chunks.push(buffer);
        }

        return chunks;
    }

    // --- Methods for other file types (these are less likely to cause memory issues) ---
    static async processPdf(filePath) {
        const pdfBuffer = fs.readFileSync(filePath);
        const pdfData = await pdf(pdfBuffer);
        return this.chunkText(pdfData.text);
    }

    static async processDocx(filePath) {
        const docxBuffer = fs.readFileSync(filePath);
        const docxResult = await mammoth.extractRawText({ buffer: docxBuffer });
        return this.chunkText(docxResult.value);
    }

    // --- This is the old chunking method, kept for PDF/DOCX ---
    static chunkText(text, chunkSize = 1000, overlap = 200) {
        const chunks = [];
        let start = 0;
        while (start < text.length) {
            const end = Math.min(start + chunkSize, text.length);
            chunks.push(text.substring(start, end));
            start = end - overlap;
        }
        return chunks;
    }
}

module.exports = DocumentProcessor;