# CoTest

**Bridging Manual and Automated Testing: A Human-Reviewed AI Approach to Functional Test Automation**

## Project Overview

CoTest explores how AI-assisted functional test case generation, combined with human review, can reduce manual software quality assurance effort while maintaining accuracy.

## Research Question

Can a human-reviewed, AI-assisted approach to functional test case generation reduce the manual effort required for software quality assurance while maintaining accuracy comparable to fully manual testing?

## Technology Stack

- Frontend: React, TypeScript, Vite
- Backend: Node.js, Express, TypeScript
- Browser Automation: Playwright
- Database: PostgreSQL
- Machine Learning: Python, pandas, scikit-learn
- Version Control: Git and GitHub
- CI/CD: GitHub Actions

## Main Subsystems

1. Web Crawler
2. Rule-Based Test Case Generator
3. LLM-Assisted Test Case Generation
4. Human Review Interface
5. Test Execution Engine
6. Reporting and Export

## Project Structure

    CoTest/
    ├── client/
    ├── server/
    ├── ml/
    ├── docs/
    │   ├── proposal/
    │   ├── diagrams/
    │   └── research/
    ├── tests/
    ├── .github/
    ├── .gitignore
    └── README.md

## Research Approach

CoTest uses a lightweight rule-based baseline and an LLM-assisted generation approach. Generated test cases are reviewed by a human before execution.

The project evaluates test case quality, human review effort, and execution outcomes. A decision tree classifier will also be explored to analyse factors associated with test case acceptance.

## Project Status

Currently in development.

## Academic Information

- Module: 6CS007 – Project and Professionalism
- Group: L6CG7
