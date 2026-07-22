import { runIngestion } from "../src/lib/knowledge/ingest";

runIngestion()
  .then((result) => {
    console.log(
      `Ingestion complete: ${result.chunksIndexed} chunks indexed from ${result.connectorsRun} connector(s).`,
    );
  })
  .catch((error) => {
    console.error("Ingestion failed:", error);
    process.exitCode = 1;
  });
