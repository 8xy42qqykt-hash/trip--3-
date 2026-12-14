import React, { useEffect, useState } from 'react';
import {
  PaperPlaneTilt,
  ShoppingCart,
  GameController,
  CalendarBlank,
  MapTrifold,
  Gear,
} from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';

export type TabKey = 'trips' | 'messages' | 'groceries' | 'games' | 'schedule' | 'my_trip' | 'settings';

interface BottomTabBarProps {
  activeTab: TabKey;
  onChangeTab: (tab: TabKey) => void;
  isHidden?: boolean;
  hidden?: boolean;
  secondaryTab?: 'groceries' | 'games';
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({
  activeTab,
  onChangeTab,
  isHidden = false,
  hidden = false,
  secondaryTab = 'games',
}) => {
  const { t } = useLanguage();
  // Listen directly to keyboard/input-focus events to guarantee closing on every device immediately
  const [eventHidden, setEventHidden] = useState(false);

  useEffect(() => {
    const handleKbToggle = (e: any) => {
      const open = Boolean(e?.detail?.isOpen);
      setEventHidden(open);
    };

    window.addEventListener('trip:keyboard-toggle', handleKbToggle);
    return () => {
      window.removeEventListener('trip:keyboard-toggle', handleKbToggle);
    };
  }, []);

  if (isHidden || hidden || eventHidden) {
    return null;
  }

  const tabs: { key: TabKey; label: string; Icon: React.ComponentType<any> }[] = [
    { key: 'messages', label: t('Messages'), Icon: PaperPlaneTilt },
    { key: 'schedule', label: t('Plans'), Icon: CalendarBlank },
    secondaryTab === 'games'
      ? { key: 'games', label: t('Games'), Icon: GameController }
      : { key: 'groceries', label: t('Groceries'), Icon: ShoppingCart },
    { key: 'my_trip', label: t('Map'), Icon: MapTrifold },
    { key: 'settings', label: t('Settings'), Icon: Gear },
  ];

  return (
    <nav
      role="navigation"
      aria-label={t('Bottom Navigation')}
      className="fixed bottom-0 left-0 right-0 z-40 isolate select-none pointer-events-auto"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-12 bottom-0 z-0"
        style={{
          backgroundImage: 'linear-gradient(to top, #000 0%, rgba(0,0,0,0.92) 45%, rgba(0,0,0,0) 100%)',
        }}
      />
      <div
        className="relative z-10 mx-auto grid max-w-lg grid-cols-5 items-center px-1 pt-0 pb-0"
        style={{ paddingBottom: 'max(0px, calc(var(--app-safe-area-bottom, env(safe-area-inset-bottom, 0px)) - 8px))' }}
      >
        {tabs.map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onChangeTab(key)}
              className="flex flex-col items-center justify-center py-0 min-h-[44px] w-full cursor-pointer active-press group"
            >
              <span className="relative">
                <Icon
                  size={23}
                  weight={isActive ? 'fill' : 'regular'}
                  className={`transition-colors duration-150 ${
                    isActive ? 'text-[#0A84FF]' : 'text-slate-400'
                  }`}
                />
              </span>
              <span
                className={`text-[11px] leading-none tracking-tight mt-px transition-colors duration-150 ${
                  isActive ? 'text-[#0A84FF] font-bold' : 'text-slate-400 font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
