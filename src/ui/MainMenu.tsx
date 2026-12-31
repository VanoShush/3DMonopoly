import { useEffect, useRef, useState } from 'react';
import { DURATION_OPTIONS } from '../data/balance';
import { PLOT_DEFS } from '../data/plots';
import type { Character, DeathMode } from '../data/types';
import { platform } from '../platform';
import { useGame } from '../store/gameStore';
import { MenuBackdrop } from './MenuBackdrop';

const HOW_TO_STEPS = [
  {
    number: '01',
    title: 'Найдите Никиту',
    text: 'Он передаст письмо деда и первый задаток.',
  },
  {
    number: '02',
    title: 'Купите участок',
    text: 'Земля и недвижимость — основа вашего капитала.',
  },
  {
    number: '03',
    title: 'Постройте бизнес',
    text: 'Кофейня, магазин, отель, пекарня или бар. Наймите сотрудника.',
  },
  {
    number: '04',
    title: 'Доживите до итогов',
    text: 'Ешьте, спите и завершайте месяц. Доход придёт в конце.',
  },
  {
    number: '05',
    title: 'Следите за ОД',
    text: 'ОД — очки действия: 2 в месяц на покупку участка, стройку, улучшение, ремонт и смену. Не хватает — дождитесь следующего месяца или возьмите +1 ОД за рекламу в паузе.',
  },
];

export function MainMenu() {
  const saveExists = useGame((state) => state.saveExists);
  const saveLabel = useGame((state) => state.saveLabel);
  const menuBusy = useGame((state) => state.menuBusy);
  const continueGame = useGame((state) => state.continueGame);
  const startNewGame = useGame((state) => state.startNewGame);
  const deleteSave = useGame((state) => state.deleteSave);
  const openOverlay = useGame((state) => state.openOverlay);

  const [newGameOpen, setNewGameOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [name, setName] = useState('Игрок');
  const nameTouched = useRef(false);
  const [character, setCharacter] = useState<Character>('male');
  const [deathMode, setDeathMode] = useState<DeathMode>('soft');
  const [years, setYears] = useState<2 | 5 | 10>(2);

  useEffect(() => {
    let cancelled = false;
    void platform
      .init()
      .then(() => platform.getPlayerName())
      .then((playerName) => {
        if (cancelled || !playerName || nameTouched.current) return;
        const trimmed = playerName.trim().slice(0, 18);
        if (!trimmed) return;
        setName((current) =>
          current === 'Игрок' || !current.trim() ? trimmed : current,
        );
      })
      .catch(() => {
        // Имя с платформы не критично — остаётся значение по умолчанию.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!newGameOpen && !howToOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      if (howToOpen) setHowToOpen(false);
      else setNewGameOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newGameOpen, howToOpen]);

  const start = () => {
    startNewGame({
      name: name.trim() || 'Игрок',
      character,
      deathMode,
      years,
    });
  };

  return (
    <div className="menu-screen">
      <div className="menu-art" aria-hidden="true">
        <div className="menu-sun" />
        <div className="menu-cloud menu-cloud--one" />
        <div className="menu-cloud menu-cloud--two" />
        <div className="menu-hill menu-hill--back" />
        <div className="menu-hill menu-hill--mid" />
        <div className="menu-hill menu-hill--front" />
        <div className="menu-village">
          <span className="menu-house menu-house--1" />
          <span className="menu-house menu-house--2" />
          <span className="menu-house menu-house--3" />
          <span className="menu-house menu-house--4" />
          <span className="menu-house menu-house--5" />
          <span className="menu-church" />
        </div>
        <div className="menu-mist" />
      </div>
      <MenuBackdrop />
      <div className="menu-scrim" aria-hidden="true" />

      <div className="menu-ui">
        <header className="menu-topbar">
          <div className="menu-brand">
            <span className="menu-brand__mark">ДМ</span>
            <span>Долина Магнатов</span>
          </div>
          <span className="menu-phase">Релиз 1.2</span>
        </header>

        <main className="menu-stage">
          <section className="menu-hero">
            <p className="eyebrow">Экономическая песочница в деревне</p>
            <h1>
              Долина <em>Магнатов</em>
            </h1>
            <p className="menu-lead">
              Вы получили в наследство старую мастерскую. Деревня вымирает, земля
              дешевеет, а у вас есть две руки, $1 500 и целая долина возможностей.
            </p>
            <div className="menu-tags">
              <span>{PLOT_DEFS.length} участков</span>
              <span>5 бизнесов</span>
              <span>8 минут = месяц</span>
              <span>2 ОД в месяц</span>
            </div>

            <div className="menu-actions">
              {saveExists && (
                <button
                  type="button"
                  className="button button--primary button--large"
                  disabled={menuBusy}
                  onClick={() => void continueGame()}
                >
                  <span>{menuBusy ? 'Загрузка…' : 'Продолжить'}</span>
                  <small>{saveLabel}</small>
                </button>
              )}
              <button
                type="button"
                className={`button button--large ${
                  saveExists ? 'button--glass' : 'button--primary'
                }`}
                onClick={() => setNewGameOpen(true)}
              >
                Новая игра
              </button>
            </div>

            <div className="menu-links">
              <button
                type="button"
                className="button button--glass"
                onClick={() => setHowToOpen(true)}
              >
                Как играть
              </button>
              <button
                type="button"
                className="button button--glass"
                onClick={() => openOverlay('settings')}
              >
                Настройки
              </button>
              <button
                type="button"
                className="button button--glass"
                onClick={() => openOverlay('controls')}
              >
                Управление
              </button>
            </div>

            {saveExists && (
              <button
                type="button"
                className={`text-button ${deleteArmed ? 'text-button--danger' : ''}`}
                onClick={() => {
                  if (!deleteArmed) {
                    setDeleteArmed(true);
                    return;
                  }
                  setDeleteArmed(false);
                  void deleteSave();
                }}
                onBlur={() => setDeleteArmed(false)}
              >
                {deleteArmed
                  ? 'Нажмите ещё раз, чтобы удалить сохранение'
                  : 'Удалить сохранение'}
              </button>
            )}
          </section>
        </main>

        <footer className="menu-footer">
          <span>Долина Магнатов · v1.2.0</span>
          <span>Кликните, чтобы включить звук · Three.js · React</span>
        </footer>
      </div>

      {howToOpen && (
        <div
          className="menu-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setHowToOpen(false);
          }}
        >
          <section
            className="menu-modal menu-modal--howto"
            role="dialog"
            aria-modal="true"
            aria-label="Как играть"
          >
            <header className="menu-modal__header">
              <div>
                <p className="eyebrow">Как играть</p>
                <h2>Тихие Ключи ждут хозяина</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setHowToOpen(false)}
                aria-label="Закрыть"
              >
                ×
              </button>
            </header>
            <div className="menu-modal__body">
              <ol className="menu-steps">
                {HOW_TO_STEPS.map((step) => (
                  <li key={step.number}>
                    <span>{step.number}</span>
                    <div>
                      <strong>{step.title}</strong>
                      <p>{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="menu-note">
                <span className="menu-note__icon">!</span>
                <p>
                  Прогресс сохраняется автоматически. Один месяц длится 8 реальных
                  минут — игру можно продолжать по вечерам.
                </p>
              </div>
            </div>
            <footer className="menu-modal__footer">
              <p>
                Старт: $1 500, 2 ОД, 100% здоровья, голода и энергии.
              </p>
              <button
                type="button"
                className="button button--primary"
                onClick={() => setHowToOpen(false)}
              >
                Понятно
              </button>
            </footer>
          </section>
        </div>
      )}

      {newGameOpen && (
        <div
          className="menu-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNewGameOpen(false);
          }}
        >
          <section
            className="menu-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Новая игра"
          >
            <header className="menu-modal__header">
              <div>
                <p className="eyebrow">Новая партия</p>
                <h2>Кем вы приедете в Тихие Ключи?</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setNewGameOpen(false)}
                aria-label="Закрыть"
              >
                ×
              </button>
            </header>

            <div className="menu-modal__body">
              <label className="field">
                <span>Имя персонажа</span>
                <input
                  value={name}
                  maxLength={18}
                  onChange={(event) => {
                    nameTouched.current = true;
                    setName(event.target.value);
                  }}
                  placeholder="Игрок"
                />
              </label>

              <div className="field">
                <span>Персонаж</span>
                <div className="choice-grid choice-grid--two">
                  <button
                    type="button"
                    className={`choice-card ${character === 'male' ? 'is-active' : ''}`}
                    onClick={() => setCharacter('male')}
                  >
                    <span className="avatar avatar--male">
                      <i className="avatar__head" />
                      <i className="avatar__body" />
                    </span>
                    <strong>Алексей</strong>
                    <small>Мужской персонаж</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-card ${character === 'female' ? 'is-active' : ''}`}
                    onClick={() => setCharacter('female')}
                  >
                    <span className="avatar avatar--female">
                      <i className="avatar__head" />
                      <i className="avatar__body" />
                    </span>
                    <strong>Анна</strong>
                    <small>Женский персонаж</small>
                  </button>
                </div>
              </div>

              <div className="field">
                <span>Длительность партии</span>
                <div className="segmented">
                  {DURATION_OPTIONS.map((option) => (
                    <button
                      type="button"
                      key={option.years}
                      className={years === option.years ? 'is-active' : ''}
                      onClick={() => setYears(option.years)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {saveExists && (
                <div className="callout callout--danger">
                  <strong>Текущее сохранение будет заменено.</strong> Новая партия
                  начнётся с чистого листа, а прогресс «{saveLabel}» нельзя будет
                  вернуть.
                </div>
              )}

              <div className="field">
                <span>Смерть</span>
                <div className="choice-grid choice-grid--two">
                  <button
                    type="button"
                    className={`choice-card choice-card--compact ${
                      deathMode === 'soft' ? 'is-active' : ''
                    }`}
                    onClick={() => setDeathMode('soft')}
                  >
                    <strong>Мягкая</strong>
                    <small>Можно очнуться, потеряв деньги на руках.</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-card choice-card--compact ${
                      deathMode === 'hard' ? 'is-active' : ''
                    }`}
                    onClick={() => setDeathMode('hard')}
                  >
                    <strong>Хардкор</strong>
                    <small>Смерть означает полный вайп партии.</small>
                  </button>
                </div>
              </div>
            </div>

            <footer className="menu-modal__footer">
              <p>
                Старт: $1 500, 2 ОД, 100% здоровья, голода и энергии.
              </p>
              <button
                type="button"
                className="button button--primary"
                onClick={start}
              >
                Приехать в деревню
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
