import { Fragment, useMemo, useState } from "react";
import { formatRub } from "../utils/formatRub.js";
import { formatUpdatedAt } from "../utils/formatUpdatedAt.js";
import {
  catalogToRegionSelectOptions,
  setPriceRegion,
  usePriceData,
} from "../services/priceApi";
import { filterPriceRows } from "./priceSearch";
import { usePriceNarrowViewport } from "../hooks/usePriceNarrowViewport";
import { downloadSelectedMaterialsExcel } from "../utils/xlsxExport.js";
import InstallBanner from "./InstallBanner.jsx";
import { useInstallPrompt } from "../hooks/useInstallPrompt.js";
import "./PricePage.css";

function formatPriceCell(value) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return formatRub(Number(value));
}

function getPriceByRegion(row, region, key) {
  if (!row) return undefined;
  const regional = region ? row.regionalPrices?.[region]?.[key] : undefined;
  if (regional != null) return regional;
  return row[key];
}

function getPriceRowKey(row, region) {
  return `${row.article}-${region || "default"}`;
}

function PriceRowDetailCard({ row, selectedRegion }) {
  return (
    <div className="price-page__detail-card">
      <p className="price-page__detail-name">
        {row.name?.trim() ? row.name : "—"}
      </p>
      <dl className="price-page__detail-meta">
        <div className="price-page__detail-meta-row">
          <dt>Артикул</dt>
          <dd>{row.article ?? "—"}</dd>
        </div>
        <div className="price-page__detail-meta-row">
          <dt>Ед. изм.</dt>
          <dd>{row.units?.trim() ? row.units : "—"}</dd>
        </div>
        <div className="price-page__detail-meta-row">
          <dt>₽ / м²</dt>
          <dd>
            {formatPriceCell(
              getPriceByRegion(row, selectedRegion, "pricePerM2")
            )}
          </dd>
        </div>
        <div className="price-page__detail-meta-row">
          <dt>₽ / ед.</dt>
          <dd>
            {formatPriceCell(
              getPriceByRegion(row, selectedRegion, "pricePerUnit")
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

const toSelectedMaterial = (row, region) => ({
  article: String(row.article ?? "").trim(),
  name: String(row.name ?? "").trim(),
  units: String(row.units ?? "").trim(),
  pricePerM2: getPriceByRegion(row, region, "pricePerM2"),
  pricePerUnit: getPriceByRegion(row, region, "pricePerUnit"),
  currencyCode: String(row.currencyCode ?? "").trim(),
  region: String(region ?? "").trim(),
  regionalPrices: row.regionalPrices ?? {},
});

const PricePage = () => {
  const [query, setQuery] = useState("");
  const [expandedRowKey, setExpandedRowKey] = useState(null);
  const [selectedMaterials, setSelectedMaterials] = useState([]);
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const isPriceNarrow = usePriceNarrowViewport();
  const installPrompt = useInstallPrompt();
  const {
    list: priceList,
    error,
    loaded,
    loading,
    regionCatalog,
    selectedRegion,
    sourceUpdatedAt,
  } = usePriceData();

  const updatedAtLabel = formatUpdatedAt(sourceUpdatedAt);

  const visibleRegionOptions = useMemo(
    () => catalogToRegionSelectOptions(regionCatalog),
    [regionCatalog]
  );

  const isPriceRegionsLoading = loading || (!loaded && !error);

  const selectedRegionValue = useMemo(() => {
    if (isPriceRegionsLoading || visibleRegionOptions.length === 0) return "";
    if (visibleRegionOptions.some((option) => option.value === selectedRegion)) {
      return selectedRegion;
    }
    return visibleRegionOptions[0]?.value ?? "";
  }, [isPriceRegionsLoading, visibleRegionOptions, selectedRegion]);

  const selectedRegionLabel = useMemo(() => {
    const option = visibleRegionOptions.find(
      (item) => item.value === selectedRegion
    );
    return option?.label || selectedRegion;
  }, [visibleRegionOptions, selectedRegion]);

  const handleRegionChange = (optionValue) => {
    if (!optionValue) return;
    setPriceRegion(optionValue);
  };

  const selectedArticles = useMemo(
    () => new Set(selectedMaterials.map((item) => item.article)),
    [selectedMaterials]
  );

  const currentSelectedMaterials = useMemo(() => {
    if (selectedMaterials.length === 0) return selectedMaterials;
    const rowsByArticle = new Map(
      priceList.map((row) => [String(row.article ?? "").trim(), row])
    );
    return selectedMaterials.map((item) => {
      const row = rowsByArticle.get(item.article);
      if (!row) return item;
      const rowRegion = Object.keys(row.regionalPrices ?? {})[0] ?? "";
      if (selectedRegion && rowRegion && rowRegion !== selectedRegion) {
        return item;
      }
      return toSelectedMaterial(row, selectedRegion);
    });
  }, [selectedMaterials, priceList, selectedRegion]);

  const hasSelectedMaterials = currentSelectedMaterials.length > 0;
  const isSelectedView = showSelectedOnly && hasSelectedMaterials;

  const toggleSelectedMaterial = (row) => {
    const article = String(row.article ?? "").trim();
    if (!article) return;
    const isRemoving = selectedMaterials.some((item) => item.article === article);
    setSelectedMaterials((prev) => {
      if (prev.some((item) => item.article === article)) {
        return prev.filter((item) => item.article !== article);
      }
      return [...prev, toSelectedMaterial(row, selectedRegion)];
    });
    if (isRemoving && selectedMaterials.length === 1) {
      setShowSelectedOnly(false);
    }
  };

  const filtered = useMemo(() => {
    const source = isSelectedView ? currentSelectedMaterials : priceList;
    return filterPriceRows(source, query);
  }, [query, priceList, currentSelectedMaterials, isSelectedView]);

  const handleExportSelected = () => {
    downloadSelectedMaterialsExcel(currentSelectedMaterials, {
      regionLabel: selectedRegionLabel,
      updatedAtLabel,
    });
  };

  return (
    <div className="price-page">
      <main className="price-page__main">
        <div className="price-page__heading">
          {installPrompt.installed ? (
            <img
              className="price-page__logo"
              src={`${import.meta.env.BASE_URL}logo-header.png`}
              alt="Acoustic Group"
            />
          ) : (
            <button
              type="button"
              className="price-page__logo-button"
              onClick={() => {
                void installPrompt.offerInstall();
              }}
              aria-label="Предложить установку приложения"
            >
              <img
                className="price-page__logo"
                src={`${import.meta.env.BASE_URL}logo-header.png`}
                alt=""
              />
            </button>
          )}
          <h1 className="price-page__title">Прайс</h1>
          {updatedAtLabel ? (
            <p className="price-page__updated">обновлён {updatedAtLabel}</p>
          ) : null}
        </div>
        <InstallBanner prompt={installPrompt} />
        {error && (
          <p className="price-page__empty">
            Не удалось загрузить прайс: {error}
          </p>
        )}
        {!error && loaded && filtered.length === 0 && (
          <p className="price-page__empty">
            {isSelectedView
              ? "По запросу среди выбранных ничего не найдено"
              : query.trim()
                ? "По запросу ничего не найдено"
                : "Прайс для выбранного региона пуст"}
          </p>
        )}

        <label className="price-page__search-label" htmlFor="price-region">
          Регион
        </label>
        <select
          id="price-region"
          className="price-page__search price-page__region-select"
          value={selectedRegionValue}
          onChange={(e) => handleRegionChange(e.target.value)}
          disabled={isPriceRegionsLoading || visibleRegionOptions.length === 0}
        >
          {isPriceRegionsLoading ? (
            <option value="">Загрузка регионов...</option>
          ) : visibleRegionOptions.length === 0 ? (
            <option value="">Регионы не найдены</option>
          ) : (
            visibleRegionOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))
          )}
        </select>

        <label className="price-page__search-label" htmlFor="price-search">
          Поиск по артикулу или наименованию
        </label>
        <div className="price-page__search-row">
          <input
            id="price-search"
            className="price-page__search"
            type="search"
            autoComplete="off"
            placeholder="Артикул или название"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {hasSelectedMaterials ? (
            <button
              type="button"
              className={`price-page__selected-button${
                isSelectedView ? " price-page__selected-button--active" : ""
              }`}
              onClick={() => setShowSelectedOnly((prev) => !prev)}
              aria-pressed={isSelectedView}
              aria-label={`Выбранные материалы: ${currentSelectedMaterials.length}`}
            >
              Выбранные
              <span className="price-page__selected-count">
                {currentSelectedMaterials.length}
              </span>
            </button>
          ) : null}
          {hasSelectedMaterials ? (
            <button
              type="button"
              className="price-page__export-button"
              onClick={handleExportSelected}
            >
              Выгрузить в Excel
            </button>
          ) : null}
        </div>

        <div className="price-page__table-wrap">
          <table className="price-page__table">
            <thead>
              <tr>
                <th scope="col">Артикул</th>
                <th scope="col">Наименование</th>
                <th scope="col">Ед.изм.</th>
                <th scope="col">₽ / м²</th>
                <th scope="col">₽ / ед.</th>
                <th scope="col">Действие</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const rowKey = getPriceRowKey(row, selectedRegion);
                const isExpanded = expandedRowKey === rowKey;
                const isSelected = selectedArticles.has(
                  String(row.article ?? "").trim()
                );
                const rowClassName = [
                  isExpanded ? "price-page__row--expanded" : "",
                  isSelected ? "price-page__row--selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ") || undefined;

                return (
                  <Fragment key={rowKey}>
                    <tr
                      className={rowClassName}
                      onClick={() =>
                        setExpandedRowKey((prev) =>
                          prev === rowKey ? null : rowKey
                        )
                      }
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setExpandedRowKey((prev) =>
                            prev === rowKey ? null : rowKey
                          );
                        }
                      }}
                    >
                      <td className="price-page__article">{row.article}</td>
                      <td className="price-page__name">
                        <span className="price-page__name-cell">
                          {isPriceNarrow ? (
                            <span
                              className={`price-page__row-trigger${
                                isExpanded
                                  ? " price-page__row-trigger--expanded"
                                  : ""
                              }`}
                              aria-hidden
                            />
                          ) : null}
                          <span className="price-page__name-text">
                            {row.name?.trim() ? row.name : "—"}
                          </span>
                        </span>
                      </td>
                      <td className="price-page__units">
                        {row.units?.trim() ? row.units : "—"}
                      </td>
                      <td>
                        {formatPriceCell(
                          getPriceByRegion(row, selectedRegion, "pricePerM2")
                        )}
                      </td>
                      <td>
                        {formatPriceCell(
                          getPriceByRegion(row, selectedRegion, "pricePerUnit")
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`price-page__add-button${
                            isSelected ? " price-page__add-button--selected" : ""
                          }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectedMaterial(row);
                          }}
                          aria-label={
                            isSelected
                              ? `Убрать ${row.article ?? ""}`
                              : `Добавить ${row.article ?? ""}`
                          }
                          aria-pressed={isSelected}
                          title={isSelected ? "Убрать" : "Добавить"}
                        >
                          <svg
                            className="price-page__add-icon"
                            viewBox="0 0 16 16"
                            aria-hidden="true"
                            focusable="false"
                          >
                            <path
                              d="M8 2.5v11M2.5 8h11"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                            />
                          </svg>
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="price-page__detail-row">
                        <td className="price-page__detail-cell" colSpan={6}>
                          <PriceRowDetailCard
                            row={row}
                            selectedRegion={selectedRegion}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
};

export default PricePage;
