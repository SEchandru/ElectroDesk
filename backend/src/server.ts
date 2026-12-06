import { app, initDbAndSeed } from "./app.js";
import { getConfig } from "./config.js";

const cfg = getConfig();

initDbAndSeed()
  .then(() => {
    app.listen(cfg.port, () => {
      console.log(`ElectroDesk Node.js API listening on http://0.0.0.0:${cfg.port}`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize ElectroDesk backend:", err);
    process.exit(1);
  });
