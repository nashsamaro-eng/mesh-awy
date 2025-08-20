const { Client, GatewayIntentBits, AttachmentBuilder } = require('discord.js');
const axios = require('axios');
const fs = require('fs');

// Bot configuration
const DISCORD_TOKEN = 'MTQwMDg4NTIzNzYwMDIyMzQ2Mw.GHGIQL.bECEEHzuUz9xJJ-cM4JvKdwL4ypKmfm-msLDVI'; // Replace with your actual token
const OPENROUTER_API_KEY = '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'; // Replace with your actual API key
const TARGET_USER_ID = '1162898475294412830';
const MEMORY_FILE = 'memory.json';

// Initialize Discord client
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.DirectMessages
    ]
});

// Memory management functions
function loadMemory() {
    try {
        if (fs.existsSync(MEMORY_FILE)) {
            const data = fs.readFileSync(MEMORY_FILE, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.error('Error loading memory:', error);
    }
    return { memories: [], conversationHistory: [] };
}

function saveMemory(memory) {
    try {
        fs.writeFileSync(MEMORY_FILE, JSON.stringify(memory, null, 2));
    } catch (error) {
        console.error('Error saving memory:', error);
    }
}

function addToMemory(content, type = 'general') {
    const memory = loadMemory();
    memory.memories.push({
        content: content,
        type: type,
        timestamp: new Date().toISOString()
    });
    saveMemory(memory);
}

function updateConversationHistory(userMessage, botResponse) {
    const memory = loadMemory();
    memory.conversationHistory.push({
        user: userMessage,
        bot: botResponse,
        timestamp: new Date().toISOString()
    });
    
    // Keep only last 10 conversations to prevent token limit issues
    if (memory.conversationHistory.length > 10) {
        memory.conversationHistory = memory.conversationHistory.slice(-10);
    }
    
    saveMemory(memory);
}

// Web search function
async function performWebSearch(query) {
    try {
        console.log(`Performing web search for: "${query}"`);
        
        // Try DuckDuckGo Instant Answer API first
        const ddgResponse = await axios.get(`https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`, {
            timeout: 10000
        });
        
        let searchResult = '';
        
        if (ddgResponse.data.AbstractText) {
            searchResult = ddgResponse.data.AbstractText;
        } else if (ddgResponse.data.Answer) {
            searchResult = ddgResponse.data.Answer;
        } else if (ddgResponse.data.Definition) {
            searchResult = ddgResponse.data.Definition;
        } else if (ddgResponse.data.RelatedTopics && ddgResponse.data.RelatedTopics.length > 0) {
            const topics = ddgResponse.data.RelatedTopics
                .filter(topic => topic.Text)
                .slice(0, 3)
                .map(topic => topic.Text)
                .join('\n\n');
            if (topics) {
                searchResult = topics;
            }
        }
        
        if (searchResult) {
            return `🔍 **Search Results for "${query}":**\n\n${searchResult}`;
        }
        
        // If no results from DuckDuckGo, provide a helpful response
        return `🔍 I searched for "${query}" but couldn't find specific information through my search API. Here are some suggestions:\n\n• Try searching on Google, Bing, or other search engines\n• Be more specific in your search terms\n• Check if the spelling is correct\n\nIs there anything else I can help you with?`;
        
    } catch (error) {
        console.error('Web search error:', error);
        return `❌ Sorry, I couldn't perform the web search for "${query}" right now. The search service might be temporarily unavailable. Please try again later or search manually on your preferred search engine.`;
    }
}

// Function to download and save Discord attachments
async function downloadAndSaveFile(url, filename) {
    try {
        const response = await axios.get(url, { responseType: 'stream' });
        const filePath = `./downloads/${filename}`;
        
        // Create downloads directory if it doesn't exist
        if (!fs.existsSync('./downloads')) {
            fs.mkdirSync('./downloads');
        }
        
        const writer = fs.createWriteStream(filePath);
        response.data.pipe(writer);
        
        return new Promise((resolve, reject) => {
            writer.on('finish', () => resolve(filePath));
            writer.on('error', reject);
        });
    } catch (error) {
        console.error('Error downloading file:', error);
        return null;
    }
}

// AI API function
async function getAIResponse(message, userMemories, conversationHistory, imageUrl = null) {
    try {
        // Build context from memories and conversation history
        let context = "You are Talta, a helpful Discord bot with memory capabilities. You can analyze images and perform web searches.\n\n";
        
        if (userMemories.length > 0) {
            context += "Here are things you remember:\n";
            userMemories.forEach(memory => {
                context += `- ${memory.content} (${memory.timestamp})\n`;
            });
            context += "\n";
        }
        
        if (conversationHistory.length > 0) {
            context += "Recent conversation:\n";
            conversationHistory.slice(-3).forEach(conv => {
                context += `User: ${conv.user}\nBot: ${conv.bot}\n\n`;
            });
        }
        
        console.log('Making API request to OpenRouter with DeepSeek...');
        
        // Prepare the request payload for DeepSeek
        const requestData = {
            model: 'openai/gpt-oss-20b:free',
            max_tokens: 2000,
            temperature: 0.7,
            messages: []
        };
        
        // Add system message
        requestData.messages.push({
            role: 'system',
            content: context
        });
        
        // Handle image messages - Note: DeepSeek free model may not support vision
        if (imageUrl) {
            // For DeepSeek free model, we'll include image context as text
            requestData.messages.push({
                role: 'user',
                content: `${message || "What do you see in this image?"}\n\n[Note: An image was shared but I cannot analyze images with the current model. Please describe what you'd like to know about the image.]`
            });
            console.log('Note: Image analysis not supported with DeepSeek free model');
        } else {
            requestData.messages.push({
                role: 'user',
                content: message
            });
        }
        
        console.log('Request payload:', JSON.stringify(requestData, null, 2));
        
        const response = await axios.post(
            'https://openrouter.ai/api/v1/chat/completions',
            requestData,
            {
                headers: {
                    'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
                    'HTTP-Referer': 'https://discord-bot.replit.app',
                    'X-Title': 'Discord AI Bot',
                    'Content-Type': 'application/json'
                },
                timeout: 30000
            }
        );
        
        console.log('API response received successfully');
        
        if (response.data.choices && response.data.choices[0]) {
            return response.data.choices[0].message.content;
        } else {
            console.error('Unexpected API response format:', response.data);
            return 'Sorry, I received an unexpected response format from the AI service.';
        }
    } catch (error) {
        console.error('Error getting AI response:', error);
        if (error.response) {
            console.error('Error status:', error.response.status);
            console.error('Error data:', error.response.data);
            
            // Handle specific DeepSeek API errors
            if (error.response.status === 429) {
                return 'Sorry, I\'ve hit the rate limit. Please wait a moment before trying again.';
            } else if (error.response.status === 400) {
                return 'Sorry, there was an issue with the request format. Please try rephrasing your message.';
            } else if (error.response.status === 401) {
                return 'Sorry, there\'s an authentication issue with the AI service.';
            }
        }
        return 'Sorry, I encountered an error while processing your request. Please try again.';
    }
}

// Bot event handlers
client.once('ready', async () => {
    console.log(`Bot is ready! Logged in as ${client.user.tag}`);
    console.log('Using DeepSeek Chat v3 model via OpenRouter');
    
    // Send startup message to specified user
    try {
        const user = await client.users.fetch(TARGET_USER_ID);
        await user.send('Hi! I\'m online and ready to help! 🤖 (Now powered by DeepSeek!)');
        console.log('Startup message sent successfully');
    } catch (error) {
        console.error('Error sending startup message:', error);
    }
});

client.on('messageCreate', async (message) => {
    // Ignore messages from bots
    if (message.author.bot) return;
    
    console.log(`Received message: "${message.content}" from ${message.author.tag} (ID: ${message.author.id})`);
    console.log(`Channel type: ${message.channel.type}`);
    console.log(`Bot mentioned: ${message.mentions.has(client.user)}`);
    console.log(`Is target user: ${message.author.id === TARGET_USER_ID}`);
    console.log(`Attachments: ${message.attachments.size}`);
    
    const content = message.content.toLowerCase();
    const memory = loadMemory();
    
    // Check for memory commands
    if (content.includes('add to memory') || content.includes('remember this') || content.includes('save this')) {
        const textToRemember = message.content.replace(/add to memory|remember this|save this/gi, '').trim();
        if (textToRemember) {
            addToMemory(textToRemember, 'user_request');
            await message.reply('✅ Added to my memory!');
            return;
        }
    }
    
    // Check for web search commands
    if (content.includes('search') || content.includes('web search') || content.includes('look up') || content.includes('find information about')) {
        const searchQuery = message.content.replace(/search|web search|look up|find information about/gi, '').trim();
        if (searchQuery) {
            try {
                await message.channel.sendTyping();
                console.log(`Performing web search for: "${searchQuery}"`);
                const searchResult = await performWebSearch(searchQuery);
                
                // Get AI response with search results as context
                const aiResponse = await getAIResponse(
                    `Based on this search result for "${searchQuery}": ${searchResult}\n\nPlease provide a helpful summary and any additional insights.`,
                    memory.memories,
                    memory.conversationHistory
                );
                
                await message.reply(aiResponse);
                
                // Update conversation history
                updateConversationHistory(`search: ${searchQuery}`, aiResponse);
                return;
            } catch (error) {
                console.error('Search error:', error);
                await message.reply('Sorry, I encountered an error while searching.');
                return;
            }
        }
    }
    
    // Check if bot should respond (mentioned, DM, or from target user)
    const shouldRespond = message.mentions.has(client.user) || 
                         message.channel.type === 'DM' || 
                         message.author.id === TARGET_USER_ID;
    
    console.log(`Should respond: ${shouldRespond}`);
    
    if (shouldRespond) {
        try {
            console.log('Sending typing indicator...');
            await message.channel.sendTyping();
            
            // Check for image attachments
            let imageUrl = null;
            let messageText = message.content;
            
            if (message.attachments.size > 0) {
                const attachment = message.attachments.first();
                console.log(`Attachment detected: ${attachment.name}, type: ${attachment.contentType}`);
                
                if (attachment.contentType && attachment.contentType.startsWith('image/')) {
                    imageUrl = attachment.url;
                    console.log(`Image detected: ${imageUrl}`);
                    
                    // Download and save the image locally
                    const timestamp = Date.now();
                    const fileExtension = attachment.name.split('.').pop() || 'jpg';
                    const savedFileName = `image_${timestamp}.${fileExtension}`;
                    
                    try {
                        const savedPath = await downloadAndSaveFile(attachment.url, savedFileName);
                        if (savedPath) {
                            console.log(`Image saved to: ${savedPath}`);
                            addToMemory(`Image "${attachment.name}" saved as ${savedFileName}`, 'file_upload');
                        }
                    } catch (error) {
                        console.error('Error saving image:', error);
                    }
                    
                    // If no message text, add default prompt for image analysis
                    if (!messageText.trim()) {
                        messageText = "I've received an image but cannot analyze it with the current model. Could you describe what you'd like to know about it?";
                    }
                } else {
                    // Handle other file types
                    const timestamp = Date.now();
                    const savedFileName = `file_${timestamp}_${attachment.name}`;
                    
                    try {
                        const savedPath = await downloadAndSaveFile(attachment.url, savedFileName);
                        if (savedPath) {
                            console.log(`File saved to: ${savedPath}`);
                            addToMemory(`File "${attachment.name}" saved as ${savedFileName}`, 'file_upload');
                            await message.reply(`📁 File "${attachment.name}" has been saved successfully!`);
                            return;
                        }
                    } catch (error) {
                        console.error('Error saving file:', error);
                        await message.reply('❌ Sorry, I couldn\'t save that file.');
                        return;
                    }
                }
            }
            
            console.log('Getting AI response with DeepSeek...');
            // Get AI response with context and possible image
            const aiResponse = await getAIResponse(
                messageText,
                memory.memories,
                memory.conversationHistory,
                imageUrl
            );
            
            console.log(`AI Response received: "${aiResponse}"`);
            
            // Send response
            await message.reply(aiResponse);
            
            // Update conversation history
            const historyText = imageUrl ? `${messageText} [Image attached]` : messageText;
            updateConversationHistory(historyText, aiResponse);
            
        } catch (error) {
            console.error('Error processing message:', error);
            console.error('Full error details:', error.response?.data || error.message);
            await message.reply('Sorry, I encountered an error while processing your request.');
        }
    }
});

client.on('error', (error) => {
    console.error('Discord client error:', error);
});

// Login to Discord
client.login(DISCORD_TOKEN);