Context-Aware Conversational Chatbot

This project is a simple customer support chatbot that can handle multi-turn conversations by remembering context and responding accordingly.

Overview

The chatbot is designed to understand the flow of a conversation instead of replying to single messages in isolation. It keeps track of important details like order ID and issue type, which allows it to guide users step-by-step similar to a real support assistant.

The main goal of this project is to simulate how real customer support systems work using lightweight logic instead of complex AI models.

How It Works

The chatbot works using three main components:

Intent Recognition
It identifies what the user wants, such as checking order status, requesting a refund, or reporting an issue.

Context Memory
It stores important details from the conversation, including:
Order ID
Issue type
Conversation stage

Dialogue Handling
It uses both the current message and stored context to generate meaningful responses and ask relevant follow-up questions.

Example Conversations

Lost Package Scenario
User: Hi, I’m waiting for my order
Bot: Sure, what’s your order ID?
User: #104857
Bot: Is it marked as delivered or still in transit?

Refund Request Scenario
User: I want a refund
Bot: I can help with that. What’s your order ID?
User: #993311, item arrived damaged
Bot: Sorry about that. Do you have photos of the damage?

Features

Multi-turn conversation support
Context-aware responses
Basic intent detection
Order ID extraction using patterns
Clean user interface with dark and light mode
Demo scenarios included

Tech Stack

HTML
CSS
JavaScript

This project runs entirely in the browser and does not require any backend or external APIs.

How to Run

Download or clone the repository
Open the index.html file in your browser

No additional setup is required.

Limitations

The chatbot uses rule-based logic and does not use machine learning
It supports only a limited set of predefined intents
It does not store conversations permanently

Future Improvements

Integration with AI or NLP models
Backend support for storing user sessions
Improved intent recognition
More advanced and natural responses

Project Structure

context-aware-chatbot
index.html
styles.css
app.js
README.md

Note

This project is meant to demonstrate how conversational flow and context management can be implemented using simple frontend logic.

Author

This project was built as part of learning conversational chatbot design and frontend development.
