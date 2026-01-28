
import React, { useState, useCallback, useRef } from 'react';
import JSZip from 'jszip';
import { IconUpload, IconScissors, IconDownload, IconFile, IconCheck } from './Icons';

interface FileSplitterProps {
  projectName: string;
  onFilesGenerated?: (files: File[]) => void;
}

const FileSplitter: React.FC<FileSplitterProps> = ({ projectName, onFilesGenerated }) => {
  const [file, setFile] = useState<File | null>(null);
  const [chunkSize, setChunkSize] = useState<number>(300000); // 300k chars for Gemini 3 Pro
  const [isProcessing, setIsProcessing] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [stats, setStats] = useState<{ originalSize: number; parts: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setFile(e.target.files[0]);
      setDownloadUrl(null);
      setStats(null);
    }
  };

  const processFile = async () => {
    if (!file) return;
    setIsProcessing(true);
    setDownloadUrl(null);

    try {
      const text = await file.text();
      const zip = new JSZip();
      
      let startIndex = 0;
      let partCount = 0;
      const totalLength = text.length;
      const originalName = file.name.replace(/\.[^/.]+$/, "");
      const newFilesList: File[] = [];

      while (startIndex < totalLength) {
        let endIndex = Math.min(startIndex + chunkSize, totalLength);
        if (endIndex < totalLength) {
          // Try to break at newline
          const lastNewline = text.lastIndexOf('\n', endIndex);
          if (lastNewline > startIndex) endIndex = lastNewline + 1;
        }

        const chunkText = text.substring(startIndex, endIndex);
        const partName = `${originalName}_part${String(partCount + 1).padStart(2, '0')}.txt`;
        
        zip.file(partName, chunkText);
        newFilesList.push(new File([chunkText], partName, { type: "text/plain" }));

        startIndex = endIndex;
        partCount++;
      }

      const blob = await zip.generateAsync({ type: 'blob' });
      setDownloadUrl(URL.createObjectURL(blob));
      setStats({ originalSize: file.size, parts: partCount });

      // Auto transfer to next step
      if (onFilesGenerated) {
        setTimeout(() => onFilesGenerated(newFilesList), 1500);
      }

    } catch (error) {
      console.error(error);
      alert("파일 처리 중 오류 발생");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl">
        <div className="mb-6">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <IconScissors /> 대용량 파일 분할기
          </h2>
          <p className="text-slate-400 text-sm mt-1">Gemini API 전송을 위해 텍스트를 최적화된 크기로 분할합니다.</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          <div className="space-y-6">
            <div 
              className={`h-64 border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-all
                ${file ? 'border-indigo-500 bg-slate-800' : 'border-slate-700 bg-slate-900/50 hover:bg-slate-800/50'}`}
              onClick={() => fileInputRef.current?.click()}
            >
              <input type="file" ref={fileInputRef} className="hidden" accept=".txt" onChange={handleFileSelect} />
              {file ? (
                <div className="text-center">
                  <IconFile />
                  <p className="font-bold text-white mt-2">{file.name}</p>
                  <p className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
              ) : (
                <div className="text-center text-slate-400">
                  <IconUpload />
                  <p className="mt-2 text-sm">텍스트 파일(.txt) 업로드</p>
                </div>
              )}
            </div>

            <button
              onClick={processFile}
              disabled={!file || isProcessing}
              className={`w-full py-3 rounded-xl font-bold text-white shadow-lg transition-all
                ${!file || isProcessing ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-gradient-to-r from-pink-600 to-rose-600 hover:scale-[1.02]'}`}
            >
              {isProcessing ? '처리 중...' : '파일 분할 및 압축하기'}
            </button>
          </div>

          <div className="bg-slate-950 rounded-xl border border-slate-800 p-6 flex items-center justify-center text-center">
            {downloadUrl && stats ? (
              <div className="animate-fade-in">
                <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto text-green-500 border border-green-500/20 mb-4">
                  <IconCheck />
                </div>
                <h3 className="text-lg font-bold text-white">완료! ({stats.parts} parts)</h3>
                <p className="text-indigo-400 text-sm mt-2 animate-pulse">분석기로 데이터 전송 중...</p>
                <a href={downloadUrl} download={`${file?.name}_split.zip`} className="inline-block mt-6 text-xs text-slate-500 hover:text-white underline">
                  <IconDownload /> ZIP 다운로드 (Backup)
                </a>
              </div>
            ) : (
              <p className="text-slate-600 text-sm">결과가 여기에 표시됩니다.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FileSplitter;
