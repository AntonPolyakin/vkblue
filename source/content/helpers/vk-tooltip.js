
import { onDocumentReady } from "../../utils/js-utils.js";

/**
 * @typedef {Object} TooltipOptions
 * @property {boolean} [black=false] - If true, the tooltip will have a dark style.
 * @property {string} text - The text to be displayed in the tooltip.
 * @property {Array<number>} [shift=[0, 0, 0]] - An array of three numbers specifying the offset of the tooltip along the X and Y axes. The first element is the X offset, the second is the Y offset, and the third is an additional Y offset.
 * @property {Function} [onCreate] - A function that will be called when the tooltip is created.
 * @property {boolean} [noZIndex=false] - If true, the tooltip will not have a z-index.
 * @property {boolean} [needLeft=false] - If true, the tooltip will be attached to the left edge of the element.
 * @property {string} [appendParentCls] - The class of the parent element to which the tooltip will be attached.
 * @property {boolean} [noload=false] - If true, the tooltip will not be loaded.
 * @property {string} [dir] - The direction in which the tooltip will be shown (up, down, left, right).
 * @property {boolean} [toup] - If true, the tooltip will be shown at the top.
 * @property {boolean} [forcetoup] - If true, forces the tooltip to be shown at the top.
 * @property {boolean} [forcetodown] - If true, forces the tooltip to be shown at the bottom.
 * @property {boolean} [forceright] - If true, forces the tooltip to be shown on the right.
 * @property {Array<number>} [forcexy] - Specific coordinates for the tooltip position.
 * @property {Array<number>} [forcesize] - Specific size for the tooltip.
 */

const TOOLTIP_SELECTOR = '.vkuiPopper, [role="tooltip"][id][style]';

const HIDE_TOOLTIP_SELECTOR = TOOLTIP_SELECTOR
    .split(",")
    .map(selector => `${selector.trim()}:not([data-vk-clone])`)
    .join(", ");

const TOOLTIP_TIMEOUT = 1000;
const VIEWPORT_PADDING = 8;

function getAnchorTooltip(anchor) {
    if (!anchor) {
        return null;
    }

    const ids = (anchor.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter(Boolean);

    for (const id of ids) {
        const tooltip = document.getElementById(id);

        if (tooltip?.matches(TOOLTIP_SELECTOR)) {
            return tooltip;
        }
    }

    return null;
}

function waitForAnchorTooltip(anchor, state, isActive, timeout = TOOLTIP_TIMEOUT) {
    return new Promise(resolve => {
        let finished = false;
        let timer;

        const observer = new MutationObserver(check);

        function finish(tooltip) {
            if (finished) {
                return;
            }

            finished = true;

            observer.disconnect();
            clearTimeout(timer);

            if (state.cancelWait === cancelWait) {
                state.cancelWait = null;
            }

            resolve(tooltip);
        }

        function cancelWait() {
            finish(null);
        }

        function check() {
            if (!isActive()) {
                finish(null);
                return;
            }

            const tooltip = getAnchorTooltip(anchor);

            if (tooltip) {
                finish(tooltip);
            }
        }

        state.cancelWait = cancelWait;

        timer = setTimeout(() => finish(null), timeout);

        observer.observe(anchor, {
            attributes: true,
            attributeFilter: ["aria-describedby"]
        });

        observer.observe(document.documentElement, {
            childList: true,
            subtree: true
        });

        check();
    });
}

function waitForAnchorTooltipClose(anchor, tooltip) {
    return new Promise(resolve => {
        let finished = false;

        const observer = new MutationObserver(check);

        function finish() {
            if (finished) {
                return;
            }

            finished = true;
            observer.disconnect();
            resolve();
        }

        function check() {
            const ids = (anchor.getAttribute("aria-describedby") || "")
                .split(/\s+/)
                .filter(Boolean);

            if (!tooltip.isConnected || !ids.includes(tooltip.id)) {
                finish();
            }
        }

        observer.observe(anchor, {
            attributes: true,
            attributeFilter: ["aria-describedby"]
        });

        observer.observe(document.documentElement, {
            childList: true,
            subtree: true
        });

        check();
    });
}

function dispatchMouseEvent(element, type, relatedTarget = null) {
    if (!element) {
        return;
    }

    element.dispatchEvent(
        new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            view: window,
            relatedTarget
        })
    );
}

function setImportant(element, property, value) {
    element.style.setProperty(property, value, "important");
}

function getTooltipPlacement(tooltip, anchor) {
    const arrow = tooltip?.firstElementChild;

    if (arrow) {
        const inlineStyle = arrow.style;
        const computedStyle = getComputedStyle(arrow);

        const top = inlineStyle.top || computedStyle.top;
        const bottom = inlineStyle.bottom || computedStyle.bottom;

        if (top.trim() === "100%") {
            return "top";
        }

        if (bottom.trim() === "100%") {
            return "bottom";
        }
    }

    // Резервный вариант, если структура VKUI изменится.
    const tooltipRect = tooltip.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();

    return tooltipRect.bottom <= anchorRect.top
        ? "top"
        : "bottom";
}

function positionTooltipClone(clone, original, siblingElement, targetElement, debugLog) {
    const sourceRect = siblingElement.getBoundingClientRect();
    const targetRect = targetElement.getBoundingClientRect();
    const originalRect = original.getBoundingClientRect();

    // Сторона отображения определяется самим VK.
    const placement = getTooltipPlacement(original, siblingElement);

    // Сохраняем реальный отступ оригинального тултипа.
    const gap = Math.max(
        0,
        (placement === "top"
            ? sourceRect.top - originalRect.bottom
            : originalRect.top - sourceRect.bottom) - 4
    );

    // Сбрасываем позиционирование Popper, скопированное из оригинала.
    setImportant(clone, "position", "fixed");
    setImportant(clone, "inset", "auto");
    setImportant(clone, "top", "0px");
    setImportant(clone, "left", "0px");
    setImportant(clone, "right", "auto");
    setImportant(clone, "bottom", "auto");

    setImportant(clone, "margin", "0");
    setImportant(clone, "transform", "none");
    setImportant(clone, "translate", "none");
    setImportant(clone, "scale", "none");
    setImportant(clone, "rotate", "none");

    setImportant(clone, "transition", "none");
    setImportant(clone, "animation", "none");
    setImportant(clone, "visibility", "hidden");
    setImportant(clone, "pointer-events", "none");

    const originalZIndex = getComputedStyle(original).zIndex;

    setImportant(
        clone,
        "z-index",
        originalZIndex === "auto" ? "999999" : originalZIndex
    );

    // Добавляем клон только один раз.
    if (!clone.isConnected) {
        document.body.appendChild(clone);
    }

    // Получаем реальные размеры уже отрисованного клона.
    const cloneRect = clone.getBoundingClientRect();

    const tooltipWidth = cloneRect.width;
    const tooltipHeight = cloneRect.height;

    // Центр кастомного элемента.
    const targetCenterX = targetRect.left + targetRect.width / 2;

    // Центрируем именно окно тултипа.
    let left = targetCenterX - tooltipWidth / 2;

    // Учитываем границы viewport.
    const minLeft = VIEWPORT_PADDING;

    const maxLeft = Math.max(
        minLeft,
        window.innerWidth - tooltipWidth - VIEWPORT_PADDING
    );

    left = Math.max(minLeft, Math.min(left, maxLeft));

    setImportant(clone, "left", `${left}px`);

    // Позиционируем стрелку относительно кастомного элемента.
    const arrow = clone.firstElementChild;

    if (arrow) {
        const arrowWidth = arrow.offsetWidth ||
            arrow.getBoundingClientRect().width;

        const tooltipStyle = getComputedStyle(clone);

        const borderLeft = parseFloat(tooltipStyle.borderLeftWidth) || 0;

        let arrowLeft =
            targetCenterX - left - borderLeft - arrowWidth / 2;

        // Стрелка не должна выходить за пределы тултипа.
        arrowLeft = Math.max(
            0,
            Math.min(arrowLeft, tooltipWidth - arrowWidth)
        );

        setImportant(arrow, "left", `${arrowLeft}px`);
        setImportant(arrow, "right", "auto");
        setImportant(arrow, "margin-left", "0");
    }

    // Вертикальная позиция следует решению VK.
    const top = placement === "top"
        ? targetRect.top - tooltipHeight - gap
        : targetRect.bottom + gap;

    setImportant(clone, "top", `${top}px`);
    setImportant(clone, "visibility", "visible");

    debugLog("clone positioned", {
        placement,
        gap,
        targetCenterX,
        tooltipCenterX: left + tooltipWidth / 2,
        centerOffset: left + tooltipWidth / 2 - targetCenterX,
        top,
        left,
        width: tooltipWidth,
        height: tooltipHeight
    });
}

function cleanupTooltipState(ctx, state, dispatchMouseout = false) {
    if (!state || state.cleaned) {
        return;
    }

    state.cleaned = true;

    try {
        state.cancelWait?.();
        state.cancelWait = null;
    } catch (e) { }

    try {
        state.clone?.remove();
    } catch (e) { }

    // Сначала сообщаем VK об уходе курсора.
    if (dispatchMouseout) {
        try {
            dispatchMouseEvent(
                state.siblingElement,
                "mouseout",
                ctx
            );
        } catch (e) { }
    }

    if (state.original) {
        // После ухода курсора скрываем только исходный тултип.
        // Остальные тултипы VK снова могут отображаться.
        try {
            if (state.style) {
                state.style.textContent = `
                    [data-vk-tooltip-source-hidden="1"] {
                        visibility: hidden !important;
                        pointer-events: none !important;
                    }

                    .AudioPlayerBlock__root {
                        overflow: hidden;
                    }
                `;
            }
        } catch (e) { }

        waitForAnchorTooltipClose(
            state.siblingElement,
            state.original
        ).then(() => {
            try {
                state.original.removeAttribute(
                    "data-vk-tooltip-source-hidden"
                );
            } catch (e) { }

            try {
                state.style?.remove();
            } catch (e) { }
        });
    } else {
        try {
            state.style?.remove();
        } catch (e) { }
    }

    if (state.positionFrame !== null) {
        cancelAnimationFrame(state.positionFrame);
        state.positionFrame = null;
    }

    if (state.updatePosition) {
        document.removeEventListener(
            "scroll",
            state.updatePosition,
            true
        );

        window.removeEventListener(
            "resize",
            state.updatePosition
        );

        window.visualViewport?.removeEventListener(
            "scroll",
            state.updatePosition
        );

        window.visualViewport?.removeEventListener(
            "resize",
            state.updatePosition
        );

        state.updatePosition = null;
    }

    if (ctx._vkTooltipState === state) {
        ctx._vkTooltipState = null;
        ctx._vkTooltipClone = null;
        ctx._vkTooltipOriginal = null;
        ctx._vkTooltipInjectedStyle = null;
        ctx._vkProcessing = false;
    }
}

export function setVkTooltip(options) {
    let {
        container,
        text,
        fromInline,
        fromSibling,
        siblingElement,
        debug,
        tooltipOptions = {}
    } = options || {};

    debug = !!debug;

    const log = (...args) => {
        debug && console.log("[vkTooltip]", ...args);
    };

    const warn = (...args) => {
        debug && console.warn("[vkTooltip]", ...args);
    };

    const error = (...args) => {
        debug && console.error("[vkTooltip]", ...args);
    };

    if (!container) {
        error("container is required");
        return;
    }

    if (fromSibling) {
        const onEnter = async ev => {
            const ctx = ev.currentTarget || container;

            if (ctx._vkTooltipState && !ctx._vkTooltipState.cleaned) {
                log("already processing/active");
                return;
            }

            if (!siblingElement) {
                warn("siblingElement is required");
                return;
            }

            const state = {
                siblingElement,
                original: null,
                clone: null,
                style: null,
                cancelWait: null,
                cleaned: false
            };

            ctx._vkTooltipState = state;
            ctx._vkProcessing = true;

            const isActive = () =>
                ctx._vkTooltipState === state && !state.cleaned;

            log("mouseenter");

            try {
                // На время получения тултипа скрываем оригинальные варианты VK.
                const injectedStyle = document.createElement("style");

                injectedStyle.setAttribute(
                    "data-vk-injected-style",
                    "1"
                );

                injectedStyle.textContent = `
                    ${HIDE_TOOLTIP_SELECTOR} {
                        visibility: hidden !important;
                    }

                    .AudioPlayerBlock__root {
                        overflow: hidden;
                    }
                `;

                state.style = injectedStyle;
                ctx._vkTooltipInjectedStyle = injectedStyle;

                try {
                    document.head.appendChild(injectedStyle);
                } catch (e) {
                    document.documentElement.appendChild(injectedStyle);
                }

                // Проверяем, не открыт ли уже нужный тултип.
                let original = getAnchorTooltip(siblingElement);

                if (original) {
                    log("existing tooltip found", original);
                } else {
                    // Имитируем наведение на исходную кнопку.
                    dispatchMouseEvent(
                        siblingElement,
                        "mouseover",
                        ctx
                    );

                    log("dispatched mouseover on siblingElement");

                    original = await waitForAnchorTooltip(
                        siblingElement,
                        state,
                        isActive
                    );
                }

                if (!isActive()) {
                    log("operation cancelled");
                    return;
                }

                if (!original) {
                    warn("tooltip did not appear");

                    cleanupTooltipState(ctx, state, true);
                    return;
                }

                log("original tooltip found", original);

                state.original = original;
                ctx._vkTooltipOriginal = original;

                // Закрепляем скрытие за конкретным оригинальным тултипом.
                original.setAttribute(
                    "data-vk-tooltip-source-hidden",
                    "1"
                );

                state.style.textContent = `
                    [data-vk-tooltip-source-hidden="1"] {
                        visibility: hidden !important;
                        pointer-events: none !important;
                    }

                    .AudioPlayerBlock__root {
                        overflow: hidden;
                    }
                `;

                // Создаём клон.
                const clone = original.cloneNode(true);

                state.clone = clone;
                ctx._vkTooltipClone = clone;

                clone.removeAttribute("id");
                clone.removeAttribute("aria-describedby");
                clone.setAttribute("data-vk-clone", "1");

                // Подменяем текст.
                try {
                    const span = clone.querySelector("span");

                    if (span) {
                        span.textContent = text;
                    }
                } catch (e) {
                    warn("replace tooltip text failed", e);
                }

                if (!isActive()) {
                    cleanupTooltipState(ctx, state);
                    return;
                }

                // Единая процедура позиционирования.
                const updatePosition = () => {
                    if (!isActive()) {
                        return;
                    }

                    positionTooltipClone(
                        clone,
                        original,
                        siblingElement,
                        ctx,
                        log
                    );
                };

                // Объединяем частые события прокрутки в один расчёт на кадр.
                state.positionFrame = null;

                state.updatePosition = () => {
                    if (!isActive()) {
                        return;
                    }

                    if (state.positionFrame !== null) {
                        cancelAnimationFrame(state.positionFrame);
                    }

                    state.positionFrame = requestAnimationFrame(() => {
                        state.positionFrame = null;
                        updatePosition();
                    });
                };

                // Отслеживаем прокрутку страницы и вложенных контейнеров.
                document.addEventListener("scroll", state.updatePosition, {
                    capture: true,
                    passive: true
                });

                window.addEventListener("resize", state.updatePosition, {
                    passive: true
                });

                // Учитываем изменения visual viewport.
                window.visualViewport?.addEventListener(
                    "scroll",
                    state.updatePosition,
                    { passive: true }
                );

                window.visualViewport?.addEventListener(
                    "resize",
                    state.updatePosition,
                    { passive: true }
                );

                // Два кадра на завершение первоначального позиционирования VK.
                await new Promise(resolve => {
                    requestAnimationFrame(() => {
                        requestAnimationFrame(resolve);
                    });
                });

                if (!isActive()) {
                    return;
                }

                updatePosition();

                if (!isActive()) {
                    cleanupTooltipState(ctx, state);
                    return;
                }

                ctx._vkProcessing = false;

                log("enter done");

            } catch (e) {
                error("mouseenter failed", e);

                cleanupTooltipState(ctx, state, true);
            }
        };

        const onLeave = ev => {
            const ctx = ev.currentTarget || container;

            log("mouseleave");

            const state = ctx._vkTooltipState;

            if (state) {
                cleanupTooltipState(ctx, state, true);
            } else {
                ctx._vkProcessing = false;
            }

            log("leave done");
        };

        try {
            if (container._vk_onEnter) {
                container.removeEventListener(
                    "mouseenter",
                    container._vk_onEnter
                );
            }

            if (container._vk_onLeave) {
                container.removeEventListener(
                    "mouseleave",
                    container._vk_onLeave
                );
            }
        } catch (e) { }

        container._vk_onEnter = onEnter;
        container._vk_onLeave = onLeave;

        container.addEventListener("mouseenter", onEnter);
        container.addEventListener("mouseleave", onLeave);

        log("fromSibling handlers attached");

        return;
    }

    const tooltipBound = window.__vk_tooltipBound ||
        (window.__vk_tooltipBound = new WeakMap());

    if (tooltipBound.get(container)) {
        return;
    }

    const obj = Object.assign(
        {
            text,
            black: 1
        },
        tooltipOptions
    );

    if (fromInline) {
        container.setAttribute(
            "onmouseover",
            `(globalThis?.showTooltip)(this, ${JSON.stringify(obj)})`
        );
    } else {
        onDocumentReady(() => {
            if (tooltipBound.get(container)) {
                return;
            }

            container.addEventListener("mouseover", event => {
                const showTooltip =
                    globalThis?.tooltips?.show ||
                    globalThis?.showTooltip;

                showTooltip && showTooltip(container, obj);
            });

            tooltipBound.set(container, true);
        });
    }
}
