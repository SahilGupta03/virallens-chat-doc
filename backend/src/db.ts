import { Pool } from "pg";
import { config } from "./config";

// One shared pool of DB connections for the whole app
export const pool = new Pool({ connectionString: config.DATABASE_URL });