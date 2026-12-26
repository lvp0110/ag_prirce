import { useInstallPrompt } from "../hooks/useInstallPrompt.js";
import "./InstallBanner.css";

const InstallBanner = () => {
  const { visible, canPrompt, ios, install, dismiss } = useInstallPrompt();

  if (!visible) return null;

  return (
    <section className="install-banner" aria-label="Установка приложения">
      <div className="install-banner__text">
        <p className="install-banner__title">Установить приложение</p>
        {canPrompt ? (
          <p className="install-banner__hint">
            Прайс можно открывать с экрана телефона как отдельное приложение.
          </p>
        ) : ios ? (
          <p className="install-banner__hint">
            Нажмите «Поделиться», затем «На экран "Домой"» и «Добавить».
          </p>
        ) : (
          <p className="install-banner__hint">
            Откройте меню браузера и выберите «Установить приложение» или «На
            главный экран».
          </p>
        )}
      </div>
      <div className="install-banner__actions">
        {canPrompt ? (
          <button
            type="button"
            className="install-banner__install"
            onClick={() => {
              void install();
            }}
          >
            Установить
          </button>
        ) : null}
        <button
          type="button"
          className="install-banner__close"
          onClick={dismiss}
          aria-label="Закрыть предложение установки"
        >
          Закрыть
        </button>
      </div>
    </section>
  );
};

export default InstallBanner;
