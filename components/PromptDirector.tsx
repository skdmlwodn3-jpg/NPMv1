
import React, { useState, useEffect, useRef } from 'react';
import { streamChatResponse, NOVELPIA_STANDARD_PROTOCOL_V2 } from '../services/geminiService';
import { ChatMessage, PersonaAnalysis } from '../types';
import { IconRobot, IconUser, IconSparkles } from './Icons';

interface PromptDirectorProps {
  projectName: string;
  masterJson: PersonaAnalysis | null;
  history: ChatMessage[];
  onUpdateHistory: (history: ChatMessage[]) => void;
}

const PromptDirector: React.FC<PromptDirectorProps> = ({ projectName, masterJson, history, onUpdateHistory }) => {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history]);

  useEffect(() => {
    if (history.length === 0 && masterJson) {
      const initMsg: ChatMessage = {
        id: 'init', role: 'model',
        text: `안녕하세요! **${projectName}**의 프롬프트 디렉터입니다.\n\n분석된 마스터 데이터를 확인했습니다. 이제 이 데이터를 바탕으로 완벽한 챗봇 시스템 프롬프트를 작성해드리겠습니다.\n\n* 원하시는 **챗봇의 문체**나 **유저와의 관계**를 말씀해 주시면 반영하겠습니다.`
      };
      onUpdateHistory([initMsg]);
    }
  }, [history.length, masterJson]);

  const getSystemInstruction = () => `
## Role: Prompt Director for Web Novels
Based on the provided Master JSON, refine a 'Chatbot Persona System Prompt'.

## Context
${JSON.stringify(masterJson, null, 2)}

## Protocol
${NOVELPIA_STANDARD_PROTOCOL_V2}

## Goal
Consult the user, refine details, and when asked, generate the FINAL SYSTEM PROMPT in a code block.
`;

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    if (!masterJson) { alert("분석 데이터가 필요합니다."); return; }

    const userMsg: ChatMessage = { id: Date.now().toString(), role: 'user', text: input };
    const newHistory = [...history, userMsg];
    onUpdateHistory(newHistory);
    setInput('');
    setIsLoading(true);

    try {
      const modelId = (Date.now() + 1).toString();
      const placeholder = [...newHistory, { id: modelId, role: 'model' as const, text: '' }];
      onUpdateHistory(placeholder);

      let text = "";
      const stream = streamChatResponse(getSystemInstruction(), newHistory, userMsg.text);
      
      for await (const chunk of stream) {
        text += chunk;
        onUpdateHistory(placeholder.map(m => m.id === modelId ? { ...m, text } : m));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 animate-fade-in-up h-[calc(100vh-200px)]">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl flex flex-col shadow-xl overflow-hidden">
        <div className="bg-slate-800/50 p-4 border-b border-slate-800 flex justify-between items-center backdrop-blur-sm">
           <div className="flex items-center gap-3">
             <div className="p-2 bg-pink-600 rounded-lg shadow-lg"><IconRobot /></div>
             <div>
               <h3 className="font-bold text-white">프롬프트 디렉터 AI</h3>
               <p className="text-xs text-slate-400">데이터 기반 시스템 프롬프트 설계</p>
             </div>
           </div>
           <button onClick={() => onUpdateHistory([])} className="text-xs text-slate-500 hover:text-white">초기화</button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-slate-900/50">
           {!masterJson && <div className="text-center text-slate-500 mt-20"><IconSparkles /><p>분석 데이터가 없습니다.</p></div>}
           {history.map(msg => (
             <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
               <div className={`flex gap-3 max-w-[80%] ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                 <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${msg.role === 'user' ? 'bg-slate-700' : 'bg-pink-600'}`}>
                   {msg.role === 'user' ? <IconUser /> : <IconRobot />}
                 </div>
                 <div className={`px-4 py-3 text-sm rounded-2xl whitespace-pre-wrap leading-relaxed ${
                   msg.role === 'user' ? 'bg-slate-700 text-white rounded-tr-none' : 'bg-slate-800 text-slate-200 border border-slate-700 rounded-tl-none'
                 }`}>
                   {msg.text}
                 </div>
               </div>
             </div>
           ))}
           <div ref={bottomRef} />
        </div>

        <div className="p-4 bg-slate-800 border-t border-slate-700">
           <div className="flex gap-2 relative">
             <input 
               value={input} onChange={e => setInput(e.target.value)} 
               onKeyDown={e => e.key === 'Enter' && handleSend()}
               placeholder={masterJson ? "요청사항을 입력하세요..." : "분석을 먼저 완료해주세요."}
               disabled={!masterJson || isLoading}
               className="flex-1 bg-slate-900 border border-slate-600 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-pink-500 text-white"
             />
             <button onClick={handleSend} disabled={!masterJson || isLoading} className="bg-pink-600 hover:bg-pink-500 text-white px-6 rounded-xl font-bold transition-colors">전송</button>
           </div>
        </div>
      </div>
    </div>
  );
};

export default PromptDirector;
