import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  children,
}) => {
  const [isMounted, setIsMounted] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const startYRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setIsMounted(true);
      setIsClosing(false);
      setDragY(0);
      setIsDragging(false);
      setHasEntered(false);
    } else if (isMounted) {
      setIsClosing(true);
      const timer = setTimeout(() => {
        setIsMounted(false);
        setIsClosing(false);
      }, 320);
      return () => clearTimeout(timer);
    }
  }, [isOpen, isMounted]);

  const requestClose = useCallback(() => {
    setIsClosing(true);
    onClose();
  }, [onClose]);
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        requestClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, requestClose]);

  if (!isMounted) return null;

  const handlePointerDown = (e: React.PointerEvent) => {
    startYRef.current = e.clientY;
    isDraggingRef.current = true;
    setIsDragging(true);
    setHasEntered(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    const delta = e.clientY - startYRef.current;
    setDragY(Math.max(0, delta));
  };

  const handlePointerUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    if (dragY > 75) {
      requestClose();
    } else {
      setDragY(0);
    }
  };

  const sheetAnimationClass = isDragging
    ? ''
    : isClosing
    ? 'animate-sheet-down'
    : hasEntered
    ? ''
    : 'animate-sheet-up';

  const backdropAnimationClass = isClosing ? 'animate-backdrop-out' : 'animate-backdrop-in';
  const sheetStyle: React.CSSProperties & { '--sheet-drag-y': string } = {
    '--sheet-drag-y': `${dragY}px`,
    transform: hasEntered ? `translateY(${isClosing ? 0 : dragY}px)` : undefined,
    transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
    backgroundImage: 'linear-gradient(to bottom, rgba(34, 34, 40, 0.98) 0%, rgba(16, 16, 18, 0.99) 58%, #000000 100%)',
  };

  return createPortal((
    <div className="fixed inset-0 z-50 flex flex-col justify-end select-none">
      <div
        onClick={requestClose}
        className={`fixed inset-0 bg-black/55 ${backdropAnimationClass}`}
      />

      <div
        role="dialog"
        aria-modal="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && !isClosing) {
            setHasEntered(true);
          }
        }}
        style={sheetStyle}
        className={`relative z-10 w-full max-w-lg mx-auto border-t border-white/[0.04] rounded-t-[32px] pt-3.5 px-6 pb-7 shadow-[0_-16px_48px_rgba(0,0,0,0.7)] ${sheetAnimationClass}`}
      >
        {/* Grabber */}
        <div className="w-12 h-1.5 bg-white/30 rounded-full mx-auto mb-4 cursor-grab active:cursor-grabbing" />
        <div onPointerDown={(e) => e.stopPropagation()} className="pb-1">
          {children}
        </div>
      </div>
    </div>
  ), document.body);
};
