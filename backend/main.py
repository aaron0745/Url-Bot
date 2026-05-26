import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from langchain_community.document_loaders import WebBaseLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_ollama import ChatOllama
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

app = FastAPI()

# Enable CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global variables to store vector store and LLM
# In a real app, you'd use a database or session-based storage
vector_store = None
embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
llm = ChatOllama(model="llama3.2", temperature=0)

class URLRequest(BaseModel):
    url: str

class QuestionRequest(BaseModel):
    question: str

import traceback

@app.post("/ingest")
async def ingest_url(request: URLRequest):
    global vector_store
    try:
        url = request.url.strip()
        if not url.startswith(("http://", "https://")):
            url = "https://" + url
            
        print(f"Ingesting URL: {url}")
        # Load content from URL
        loader = WebBaseLoader(url)
        docs = loader.load()
        print(f"Loaded {len(docs)} documents")
        
        # Split text into chunks
        text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
        splits = text_splitter.split_documents(docs)
        print(f"Split into {len(splits)} chunks")
        
        # Create vector store
        vector_store = Chroma.from_documents(
            documents=splits, 
            embedding=embeddings,
            persist_directory="./chroma_db"
        )
        print("Vector store created successfully")
        
        return {"message": f"Successfully ingested {url}", "chunks": len(splits)}
    except Exception as e:
        print("Error during ingestion:")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/chat")
async def chat(request: QuestionRequest):
    global vector_store
    if vector_store is None:
        raise HTTPException(status_code=400, detail="Please ingest a URL first.")
    
    try:
        # Setup RAG chain
        retriever = vector_store.as_retriever()
        
        template = """You are an assistant for question-answering tasks. 
        Use the following pieces of retrieved context to answer the question. 
        If you don't know the answer, just say that you don't know. 
        Use three sentences maximum and keep the answer concise.

        Question: {question} 

        Context: {context} 

        Answer:"""
        
        prompt = ChatPromptTemplate.from_template(template)
        
        def format_docs(docs):
            return "\n\n".join(doc.page_content for doc in docs)
        
        rag_chain = (
            {"context": retriever | format_docs, "question": RunnablePassthrough()}
            | prompt
            | llm
            | StrOutputParser()
        )
        
        response = rag_chain.invoke(request.question)
        return {"answer": response}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
