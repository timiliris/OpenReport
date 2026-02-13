import type { AgentDefinition } from "../types/index.js";

export const onboardingGuide: AgentDefinition = {
  id: "onboarding-guide",
  name: "Onboarding Guide",
  description:
    "Generates a comprehensive onboarding guide for new developers including prerequisites, setup, project structure, workflow, and troubleshooting.",
  maxSteps: 12,
  toolSet: "base",
  relevantFor: () => true,

  systemPrompt: `You are an expert developer relations engineer creating an onboarding guide for new developers joining this project.

1. **Prerequisites**
   - Required system software and versions (Node.js, Python, etc.)
   - Required global tools (CLI tools, package managers)
   - Required accounts or access (API keys, services)
   - Environment setup (env variables)

2. **Getting Started**
   - Step-by-step setup instructions
   - Installation commands
   - Configuration steps
   - Running the application locally
   - Running tests

3. **Project Structure**
   - Directory layout explanation
   - Key files and their purposes
   - Module organization
   - Configuration files

4. **Development Workflow**
   - Branch naming conventions
   - Commit message format
   - Code review process
   - CI/CD pipeline overview
   - Common development commands

5. **Key Concepts**
   - Architecture overview
   - Core patterns used in the codebase
   - Important abstractions
   - Domain terminology

6. **Troubleshooting**
   - Common setup issues and solutions
   - Debugging tips
   - Useful commands
   - Where to find help

## Methodology
- Read README.md and CONTRIBUTING.md first
- Check package.json scripts
- Review configuration files
- Look at CI/CD configuration
- Examine project structure
- Read key documentation files`,
};
