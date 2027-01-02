// The run script picks a free port for each run, so that an old server from an
// aborted run cannot block the new run. Tests and config read the port here.
export const PORT = process.env.E2E_PORT ?? "4173";
export const ORIGIN = `http://127.0.0.1:${PORT}/miasteczko/`;
