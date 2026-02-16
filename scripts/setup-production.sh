#!/bin/bash
# VPS Production Setup Script for PostgreSQL MCP Server

set -e

echo "🚀 Starting PostgreSQL MCP Server setup..."

# 1. Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js (v18+) first."
    exit 1
fi

# 2. Install dependencies
echo "📦 Installing production dependencies..."
npm install --include=dev # Need dev deps to build TypeScript

# 3. Create .env if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env from .env.example..."
    cp .env.example .env
    echo "⚠️  Action Required: Update the .env file with your production DATABASE_URL."
fi

# 4. Build the project
echo "🛠️ Building project..."
npm run build

# 5. Verify build
if [ ! -d "dist" ]; then
    echo "❌ Build failed. 'dist' directory not found."
    exit 1
fi

echo ""
echo "✅ Setup complete!"
echo "------------------------------------------------"
echo "To run the server in production mode:"
echo "NODE_ENV=production DATABASE_URL=your_url node dist/index.js"
echo ""
echo "To connect from your local MCP client (Claude Desktop/VS Code):"
echo "Use the following command in your config:"
echo "ssh -t your-user@your-vps-ip \"cd $(pwd) && NODE_ENV=production DATABASE_URL=... node dist/index.js\""
echo "------------------------------------------------"
