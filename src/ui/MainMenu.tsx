import { useEffect, useRef, useState } from 'react';
import { DURATION_OPTIONS } from '../data/balance';
import { PLOT_DEFS } from '../data/plots';
import type { Character, DeathMode } from '../data/types';
import { platform } from '../platform';
import { useGame } from '../store/gameStore';
import { MenuBackdrop } from './MenuBackdrop';

export function MainMenu() {
  const saveExists = useGame((state) => state.saveExists);
  const saveLabel = useGame((state) => state.saveLabel);
  const menuBusy = useGame((state) => state.menuBusy);
  const continueGame = useGame((state) => state.continueGame);
  const startNewGame = useGame((state) => state.startNewGame);
  const deleteSave = useGame((state) => state.deleteSave);
  const openOverlay = useGame((state) => state.openOverlay);

  const [newGameOpen, setNewGameOpen] = useState(false);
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
      <MenuBackdrop />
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

      <header className="menu-topbar">
        <div className="menu-brand">
          <span className="menu-brand__mark">ДМ</span>
          <span>Долина Магнатов</span>
        </div>
        <span className="menu-phase">Phase 1 · одиночный срез</span>
      </header>

      <main className="menu-layout">
        <section className="menu-hero">
          <p className="eyebrow">Экономическая песочница в деревне</p>
          <h1>
            Долина
            <br />
            <em>Магнатов</em>
          </h1>
          <p className="menu-lead">
            Вы получили в наследство старую мастерскую. Деревня вымирает, земля
            дешевеет, а у вас есть две руки, $1 500 и целая долина возможностей.
          </p>
          <div className="menu-tags">
            <span>{PLOT_DEFS.length} участков</span>
            <span>5 бизнесов</span>
            <span>8 минут = месяц</span>
            <span>2 AP в месяц</span>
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
              className={`button button--large ${saveExists ? '' : 'button--primary'}`}
              onClick={() => setNewGameOpen(true)}
            >
              Новая игра
            </button>
            <button
              type="button"
              className="button button--ghost"
              onClick={() => openOverlay('settings')}
            >
              Настройки
            </button>
            <button
              type="button"
              className="button button--ghost"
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
              {deleteArmed ? 'Нажмите ещё раз, чтобы удалить сохранение' : 'Удалить сохранение'}
            </button>
          )}
        </section>

        <aside className="menu-side">
          <div className="menu-card">
            <p className="eyebrow">Как играть</p>
            <h2>Тихие Ключи ждут хозяина</h2>
            <ol className="menu-steps">
              <li>
                <span>01</span>
                <div>
                  <strong>Найдите Никиту</strong>
                  <p>Он передаст письмо деда и первый задаток.</p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <strong>Купите участок</strong>
                  <p>Земля и недвижимость — основа вашего капитала.</p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <strong>Постройте бизнес</strong>
                  <p>Кофейня, магазин, отель, пекарня или бар. Наймите сотрудника.</p>
                </div>
              </li>
              <li>
                <span>04</span>
                <div>
                  <strong>Доживите до итогов</strong>
                  <p>Ешьте, спите и завершайте месяц. Доход придёт в конце.</p>
                </div>
              </li>
            </ol>
          </div>
          <div className="menu-note">
            <span className="menu-note__icon">!</span>
            <p>
              Прогресс сохраняется автоматически. Один месяц длится 8 реальных
              минут — игру можно продолжать по вечерам.
            </p>
          </div>
        </aside>
      </main>

      <footer className="menu-footer">
        <span>Долина Магнатов · v0.9.0</span>
        <span>Three.js · React · IndexedDB</span>
      </footer>

      {newGameOpen && (
        <div
          className="menu-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNewGameOpen(false);
          }}
        >
          <section className="menu-modal" role="dialog" aria-modal="true" aria-label="Новая игра">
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
                  <strong>Текущее сохранение будет заменено.</strong> Новая
                  партия начнётся с чистого листа, а прогресс «{saveLabel}»
                  нельзя будет вернуть.
                </div>
              )}

              <div className="field">
                <span>Смерть</span>
                <div className="choice-grid choice-grid--two">
                  <button
                    type="button"
                    className={`choice-card choice-card--compact ${deathMode === 'soft' ? 'is-active' : ''}`}
                    onClick={() => setDeathMode('soft')}
                  >
                    <strong>Мягкая</strong>
                    <small>Можно очнуться, потеряв деньги на руках.</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-card choice-card--compact ${deathMode === 'hard' ? 'is-active' : ''}`}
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
                Старт: $1 500, 2 AP, 100% здоровья, голода и энергии.
              </p>
              <button type="button" className="button button--primary" onClick={start}>
                Приехать в деревню
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
