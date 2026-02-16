import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { gscBlockchainService } from "./services/gscBlockchain";

// Make gscBlockchainService available globally
(window as any).gscBlockchainService = gscBlockchainService;

createRoot(document.getElementById("root")!).render(<App />);
