# 🐱 QueryKitty – RAG VS Code Extension

> A VS Code extension that transforms documents into an AI-powered knowledge base using Retrieval-Augmented Generation (RAG). Upload PDFs, DOCX, or TXT files and ask questions directly inside VS Code with answers grounded in your documents.

![VS Code](https://img.shields.io/badge/VS_Code-Extension-blue)
![Node.js](https://img.shields.io/badge/Node.js-18+-green)
![Express](https://img.shields.io/badge/Express.js-Backend-black)
![Supabase](https://img.shields.io/badge/Supabase-pgvector-3ECF8E)
![RAG](https://img.shields.io/badge/RAG-Powered-purple)

---

##  Features

-  Upload and index **PDF, DOCX, and TXT** documents.
-  Chat with your documents directly inside VS Code.
-  Semantic search using **vector embeddings** instead of keyword search.
-  Supports multiple LLM providers:
  - Gemini
  - OpenAI
  - Groq
-  Supports multiple embedding providers:
  - Gemini
  - OpenAI
  - Nomic
-  Real-time upload progress tracking.
-  Provider-agnostic architecture for easy model switching.

---

##  Architecture

```
VS Code Extension
        │
        ▼
 Express Backend (Node.js)
        │
 ├── Document Processor
 ├── Embedding Service
 ├── LLM Service
        │
        ▼
 Supabase + pgvector
        │
        ▼
 Semantic Retrieval
        │
        ▼
 AI Generated Response
```

---

## Tech Stack

| Layer | Technologies |
|--------|--------------|
| Frontend | VS Code Extension API, JavaScript |
| Backend | Node.js, Express.js |
| AI Models | Gemini, OpenAI, Groq |
| Embeddings | Gemini, OpenAI, Nomic |
| Database | Supabase PostgreSQL + pgvector |
| Document Parsing | pdf-parse, mammoth |
| HTTP Client | Axios |
| Configuration | dotenv |

---

##  How It Works

1. Upload a document from the VS Code extension.
2. Text is extracted and divided into overlapping chunks.
3. Each chunk is converted into vector embeddings.
4. Embeddings are stored in Supabase using pgvector.
5. User questions are embedded and matched against stored vectors.
6. The most relevant chunks are passed to the selected LLM.
7. A context-aware answer is returned in the VS Code chat panel.

---

##  Project Structure

```
QueryKitty/
├── extension.js
├── server.js
├── services/
│   ├── DocumentProcessor.js
│   ├── EmbeddingService.js
│   └── LLMService.js
├── routes/
├── webview/
├── package.json
└── README.md
```

---

##  Installation

```bash
git clone https://github.com/nihass-dot/QUERYKITT--RAG-VS-CODE-EXTENSION.git

cd QUERYKITT--RAG-VS-CODE-EXTENSION

npm install
```

Create a `.env` file:

```env
SUPABASE_URL=
SUPABASE_KEY=

GEMINI_API_KEY=
OPENAI_API_KEY=
GROQ_API_KEY=
NOMIC_API_KEY=
```

Run the backend:

```bash
node server.js
```

Open VS Code and launch **QueryKitty Chat** from the Command Palette.

---

##  Engineering Highlights

- Multi-provider architecture with interchangeable LLMs and embedding models.
- Semantic search powered by pgvector and cosine similarity.
- Modular service-based backend design.
- Streaming document processing for efficient ingestion.
- Retrieval-Augmented Generation (RAG) pipeline for grounded responses.
- Provider-specific error handling and configurable model selection.

---

## Future Improvements

- Hybrid Search (Vector + BM25)
- Multi-user document workspaces
- Citation support
- Conversation memory
- Local embedding models
- Incremental document indexing
- Docker deployment
- Authentication & workspace management

---

##  Skills Demonstrated

**Generative AI • Retrieval-Augmented Generation (RAG) • Vector Databases • Supabase • pgvector • Node.js • Express.js • VS Code Extension Development • REST APIs • Semantic Search • Prompt Engineering • LLM Integration • Document Processing • Software Architecture**

---

## 📜 License

This project is licensed under the MIT License.
