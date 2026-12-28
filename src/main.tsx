import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { markCurrentVersionAsLoaded, reloadOnceForStaleChunk } from "./lib/lazyWithRetry";

window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  reloadOnceForStaleChunk();
});

const root = document.getElementById("root");

if (root) {
  createRoot(root).render(<App />);
  window.setTimeout(markCurrentVersionAsLoaded, 10_000);
}
