// Starts the server: PORT (default 4310), DATA_FILE (default data/tasks.json).
import { createServer } from './server.mjs';

const port = Number(process.env.PORT || 4310);
const dataFile = process.env.DATA_FILE || undefined;

createServer({ dataFile }).listen(port, () => {
  console.log(`Tasks app on http://localhost:${port}`);
});
