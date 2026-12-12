

import React, { useState, useEffect, useRef } from 'react';
import { useFitness } from '../context/FitnessContext';
import { X, Send, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useLanguage } from '../context/LanguageContext';

interface AiAssistantModalProps {
    onClose: () => void;
    initialPrompt?: string;
}

type Message = {
    role: 'user' | 'model';
    content: string;
}

const AiAssistantModal: React.FC<AiAssistantModalProps> = ({ onClose, initialPrompt }) => {
    const { getAiFitnessCoachResponse } = useFitness();
    const { t } = useLanguage();
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // This effect handles the initial state of the modal.
        // It's designed to be robust in React's Strict Mode, which can cause effects to run twice in development.
        let ignore = false;

        if (initialPrompt) {
            const getInitialResponse = async () => {
                setIsLoading(true);
                const userMessage: Message = { role: 'user', content: initialPrompt };

                // Set user message immediately so it's visible.
                if (!ignore) {
                    setMessages([userMessage]);
                }
                
                try {
                    const aiResponse = await getAiFitnessCoachResponse(initialPrompt);
                    if (!ignore) { // Only update state if the component is still mounted.
                        const modelMessage: Message = { role: 'model', content: aiResponse };
                        setMessages([userMessage, modelMessage]);
                    }
                } catch (error) {
                    console.error(error);
                    if (!ignore) {
                        const errorMessage: Message = { role: 'model', content: t('ai_modal_error') };
                        setMessages([userMessage, errorMessage]);
                    }
                } finally {
                    if (!ignore) {
                        setIsLoading(false);
                    }
                }
            };
            getInitialResponse();
        } else {
            setMessages([
                { role: 'model', content: t('ai_modal_greeting') }
            ]);
        }
        
        // Cleanup function: on unmount, set the ignore flag.
        // In Strict Mode, this will run after the first mount, preventing the first (abandoned) API call from setting state.
        return () => {
            ignore = true;
        };
    }, [initialPrompt, getAiFitnessCoachResponse, t]);
    
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, isLoading]);

    const handleSendMessage = async (prompt?: string) => {
        const messageText = prompt || input;
        if (!messageText.trim() || isLoading) return;

        const userMessage: Message = { role: 'user', content: messageText };
        setMessages(prev => [...prev, userMessage]);
        if (!prompt) {
            setInput('');
        }
        setIsLoading(true);

        try {
            const aiResponse = await getAiFitnessCoachResponse(messageText);
            const modelMessage: Message = { role: 'model', content: aiResponse };
            setMessages(prev => [...prev, modelMessage]);
        } catch (error) {
            console.error(error);
            const errorMessage: Message = { role: 'model', content: t('ai_modal_error') };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleFormSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        handleSendMessage();
    };
    
    const suggestedPrompts = [
        t('ai_modal_suggestion1'),
        t('ai_modal_suggestion2'),
        t('ai_modal_suggestion3'),
        t('ai_modal_suggestion4')
    ];

    const markdownComponents = {
        h3: ({node, ...props}: any) => <h3 className="text-lg font-semibold text-accent my-2" {...props} />,
        ul: ({node, ...props}: any) => <ul className="list-disc list-inside space-y-1 my-2" {...props} />,
        li: ({node, ...props}: any) => <li className="pl-2" {...props} />,
        p: ({node, ...props}: any) => <p className="mb-2 last:mb-0" {...props} />,
        strong: ({node, ...props}: any) => <strong className="font-bold text-ink" {...props} />,
        hr: ({node, ...props}: any) => <hr className="border-line my-4" {...props} />,
    };

    return (
        <div className="fixed inset-0 bg-bg flex flex-col z-50">
            {/* Header */}
            <div className="flex-shrink-0 bg-surface pt-safe border-b border-line/60">
                <div className="flex items-center justify-between px-4 py-2">
                    <div className="flex items-center">
                        <Sparkles className="w-6 h-6 mr-3 text-accent"/>
                        <h2 className="font-display text-2xl font-bold uppercase tracking-tight">{t('ai_modal_title')}</h2>
                    </div>
                    <button onClick={onClose} aria-label="Chiudi" className="h-11 w-11 -mr-2 flex items-center justify-center rounded-xl text-muted hover:text-ink"><X /></button>
                </div>
            </div>

            {/* Chat Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((msg, index) => (
                    <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-prose p-3 rounded-2xl ${msg.role === 'user' ? 'bg-accent text-accent-ink' : 'bg-raised text-ink'}`}>
                            {msg.role === 'model' ? (
                                <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                                    {msg.content}
                                </ReactMarkdown>
                            ) : (
                                <p className="whitespace-pre-wrap">{msg.content}</p>
                            )}
                        </div>
                    </div>
                ))}
                {isLoading && (
                     <div className="flex justify-start">
                        <div className="bg-raised p-3 rounded-2xl flex items-center space-x-2">
                           <span className="w-2 h-2 bg-faint rounded-full animate-pulse"></span>
                           <span className="w-2 h-2 bg-faint rounded-full animate-pulse [animation-delay:0.2s]"></span>
                           <span className="w-2 h-2 bg-faint rounded-full animate-pulse [animation-delay:0.4s]"></span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="flex-shrink-0 bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-line/60">
                {messages.length <= 1 && !initialPrompt && (
                    <div className="grid grid-cols-2 gap-2 mb-2">
                        {suggestedPrompts.map((prompt, i) => (
                            <button key={i} onClick={() => handleSendMessage(prompt)} className="text-left text-sm p-2 bg-raised rounded-xl hover:bg-raised">
                                {prompt}
                            </button>
                        ))}
                    </div>
                )}
                <form onSubmit={handleFormSubmit} className="flex space-x-2">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={t('ai_modal_input_placeholder')}
                        className="flex-1 bg-raised rounded-2xl p-3 text-ink placeholder:text-faint outline-none focus:ring-2 focus:ring-accent border-none"
                        disabled={isLoading}
                    />
                    <button type="submit" disabled={isLoading || !input.trim()} className="p-3 bg-accent text-accent-ink rounded-2xl text-ink font-bold hover:bg-accent-strong disabled:opacity-40 disabled:cursor-not-allowed">
                        <Send />
                    </button>
                </form>
            </div>
        </div>
    );
};

export default AiAssistantModal;