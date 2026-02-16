import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load environment variables from .env.production for development
  if (mode === 'development') {
    try {
      const envContent = fs.readFileSync('.env.production', 'utf8');
      const envLines = envContent.split('\n');
      
      envLines.forEach(line => {
        const trimmedLine = line.trim();
        if (trimmedLine && !trimmedLine.startsWith('#')) {
          const [key, ...valueParts] = trimmedLine.split('=');
          if (key && valueParts.length > 0) {
            const value = valueParts.join('=');
            // Override NODE_ENV for development
            if (key === 'NODE_ENV') {
              process.env[key] = 'development';
            } else {
              process.env[key] = value;
            }
          }
        }
      });
      
      console.log('✅ Environment variables loaded from .env.production');
    } catch (error) {
      console.warn('⚠️ Could not load .env.production:', error.message);
    }
  }

  return {
    server: {
      host: "::",
      port: 8080,
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
