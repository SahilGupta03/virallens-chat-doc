// OpenAPI (Swagger) description of the API, served at /docs.
// Log in with POST /auth/login in the docs page: the browser then sends the
// auth cookie with every other request you try there.

const error = { type: "object", properties: { error: { type: "string" } } };
const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});
const json = (schemaRef: string) => ({
  "application/json": { schema: { $ref: `#/components/schemas/${schemaRef}` } },
});
const auth = [{ cookieAuth: [] }];

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Chat With Your Documents API",
    version: "1.0.0",
    description:
      "Upload PDFs and ask questions about them. Every answer cites its sources; " +
      "if nothing relevant is found the API says so instead of guessing.",
  },
  tags: [
    { name: "Auth" },
    { name: "Documents" },
    { name: "Chat" },
    { name: "System" },
  ],
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: "token" },
    },
    schemas: {
      Error: error,
      Credentials: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email", example: "you@example.com" },
          password: { type: "string", minLength: 8, maxLength: 72, example: "a-long-password" },
        },
      },
      User: {
        type: "object",
        properties: { id: { type: "string", format: "uuid" }, email: { type: "string" } },
      },
      Document: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          name: { type: "string", example: "handbook.pdf" },
          version: { type: "integer", example: 2 },
          status: { type: "string", enum: ["processing", "ready", "failed"] },
          pageCount: { type: "integer", nullable: true },
          summary: { type: "string", nullable: true },
          error: { type: "string", nullable: true, description: "Why processing failed" },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      Citation: {
        type: "object",
        properties: {
          label: { type: "string", example: "S1" },
          documentId: { type: "string", format: "uuid" },
          documentName: { type: "string" },
          version: { type: "integer" },
          replaced: { type: "boolean", description: "A newer version was uploaded after this answer" },
          pageNumber: { type: "integer" },
          snippet: { type: "string" },
        },
      },
      ChatTurn: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          question: { type: "string" },
          answer: { type: "string", example: "You get 24 days of paid leave per year [S1]." },
          found: { type: "boolean", description: "false = the answer was not found in your documents" },
          createdAt: { type: "string", format: "date-time" },
          citations: { type: "array", items: { $ref: "#/components/schemas/Citation" } },
        },
      },
    },
  },
  paths: {
    "/health": {
      get: {
        tags: ["System"],
        summary: "API and database are up",
        responses: { "200": { description: "OK" } },
      },
    },
    "/auth/signup": {
      post: {
        tags: ["Auth"],
        summary: "Create an account (also logs you in)",
        requestBody: { required: true, content: json("Credentials") },
        responses: {
          "201": { description: "Created; sets the auth cookie", content: json("User") },
          "400": errorResponse("Invalid email or password"),
          "409": errorResponse("Email already registered"),
          "429": errorResponse("Too many attempts"),
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Log in",
        requestBody: { required: true, content: json("Credentials") },
        responses: {
          "200": { description: "Logged in; sets the auth cookie", content: json("User") },
          "401": errorResponse("Wrong email or password"),
          "429": errorResponse("Too many attempts"),
        },
      },
    },
    "/auth/logout": {
      post: { tags: ["Auth"], summary: "Log out", responses: { "200": { description: "Cookie cleared" } } },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Who is logged in",
        security: auth,
        responses: { "200": { description: "Current user", content: json("User") }, "401": errorResponse("Not logged in") },
      },
    },
    "/documents": {
      get: {
        tags: ["Documents"],
        summary: "List your documents (latest versions, plus uploads in progress or failed)",
        security: auth,
        responses: {
          "200": {
            description: "Documents",
            content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/Document" } } } },
          },
        },
      },
      post: {
        tags: ["Documents"],
        summary: "Upload a PDF",
        description:
          "Processing happens in the background: poll GET /documents until status is ready. " +
          "Uploading a file with the same name as an existing document creates a new version; " +
          "once it is ready, the old version is no longer searchable.",
        security: auth,
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" } } },
            },
          },
        },
        responses: {
          "202": { description: "Accepted, processing", content: json("Document") },
          "400": errorResponse("No file"),
          "413": errorResponse("File too large"),
          "415": errorResponse("Not a PDF"),
        },
      },
    },
    "/documents/{id}": {
      delete: {
        tags: ["Documents"],
        summary: "Delete a document for good",
        description:
          "Deletes every version, the files, chunks, embeddings, summaries and every chat answer that cited it.",
        security: auth,
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        responses: { "204": { description: "Deleted" }, "404": errorResponse("Not found") },
      },
    },
    "/chat": {
      post: {
        tags: ["Chat"],
        summary: "Ask a question about your documents",
        security: auth,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["question"],
                properties: { question: { type: "string", maxLength: 2000, example: "How many days of leave do I get?" } },
              },
            },
          },
        },
        responses: {
          "200": { description: "Answer (found=false when not in your documents)", content: json("ChatTurn") },
          "503": errorResponse("Chat not configured (no API key)"),
          "429": errorResponse("Too many questions"),
        },
      },
    },
    "/chat/history": {
      get: {
        tags: ["Chat"],
        summary: "Your past questions and answers",
        security: auth,
        responses: {
          "200": {
            description: "History, oldest first",
            content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/ChatTurn" } } } },
          },
        },
      },
      delete: {
        tags: ["Chat"],
        summary: "Clear your chat history",
        security: auth,
        responses: { "204": { description: "Cleared" } },
      },
    },
  },
};
