// mouse state promises only resolve once per frame

interface ElementMouseState {
    hover: boolean
    offsetX: number
    offsetY: number
}

type ElementDataPromiseExecutor = ConstructorParameters<typeof Promise<ElementMouseState>>[0]

interface ElementData extends EventListenerObject {
    element: Element
    mouseState: ElementMouseState
    promise: Promise<ElementMouseState> | null
    resolve: (value: ElementMouseState) => void
}

const globalMouseState = {
    button0: false,
    button1: false,
    button2: false,
    button3: false,
    button4: false,
    screenX: NaN,
    screenY: NaN,
    clientX: NaN,
    clientY: NaN,
    pageX: NaN,
    pageY: NaN,
    movementX: 0,
    movementY: 0
}

const mouseEventInit = {
    bubbles: true,
    detail: 0,
    view: window,
    button: 0,
    buttons: 0,
    clientX: NaN,
    clientY: NaN,
    screenX: NaN,
    screenY: NaN,
    movementX: 0,
    movementY: 0
}

const elementMap: Map<Element, ElementData> = new Map
const elementDataArray: ElementData[] = []
let onRenderId: number
let moved = 0 // 0 no movement, 1 moved this frame, 2 moved last frame
let active = false

const globalMouseStatePromiseExecutor: ConstructorParameters<typeof Promise<typeof globalMouseState>>[0] = resolve => globalMouseStateResolve = resolve
let globalMouseStatePromise: Promise<typeof globalMouseState> | null = null
let globalMouseStateResolve: (value: typeof globalMouseState) => void

let currentElementData: ElementData
const elementMouseStatePromiseExecutor: (this: ElementData, ...args: Parameters<ElementDataPromiseExecutor>) => ReturnType<ElementDataPromiseExecutor> = function (resolve) {
    currentElementData.resolve = resolve
    elementDataArray.push(currentElementData)
    currentElementData = null as any
}

let previousScreenX = globalMouseState.screenX
let previousScreenY = globalMouseState.screenY

const globalMouseEventListener: (event: MouseEvent) => void = ({
    type,
    buttons,
    screenX,
    screenY,
    clientX,
    clientY,
    pageX,
    pageY
}) => {
    globalMouseState.button0 = !!(buttons & 1)
    globalMouseState.button1 = !!(buttons & 2)
    globalMouseState.button2 = !!(buttons & 4)
    globalMouseState.button3 = !!(buttons & 8)
    globalMouseState.button4 = !!(buttons & 16)
    globalMouseState.screenX = screenX
    globalMouseState.screenY = screenY
    globalMouseState.clientX = clientX
    globalMouseState.clientY = clientY
    globalMouseState.pageX = pageX
    globalMouseState.pageY = pageY

    if (type === 'pointermove') {
        globalMouseState.movementX += screenX - previousScreenX
        globalMouseState.movementY += screenY - previousScreenY
        moved = 1
    }

    previousScreenX = screenX
    previousScreenY = screenY

    if (!onRenderId) onRenderId = requestAnimationFrame(onRender)
}

const elementMouseEventListener: (this: ElementData, event: MouseEvent) => void = function ({ type, offsetX, offsetY }) {
    this.mouseState.offsetX = offsetX
    this.mouseState.offsetY = offsetY

    if (type === 'pointerenter')
        this.mouseState.hover = true

    if (type === 'pointerleave')
        this.mouseState.hover = false
}

const onRender = () => {
    onRenderId = NaN
    moved = 0

    if (active) {
        // mousestop if moved last frame
        if (moved === 1) {
            moved = 2
            onRenderId = requestAnimationFrame(onRender)
        } else if (moved == 2) {
            globalMouseState.movementX = globalMouseState.movementY = 0

            mouseEventInit.screenX = globalMouseState.screenX
            mouseEventInit.screenY = globalMouseState.screenY
            mouseEventInit.clientX = globalMouseState.clientX
            mouseEventInit.clientY = globalMouseState.clientY
            document.documentElement.dispatchEvent(new MouseEvent('mousestop', mouseEventInit))
        }
    }

    if (globalMouseStatePromise) {
        globalMouseStatePromise = null
        globalMouseStateResolve({ ...globalMouseState })
        globalMouseStateResolve = null as any
    }

    if (elementDataArray.length) for (let i = 0; i < elementDataArray.length; i++) {
        elementDataArray[i].promise = null
        elementDataArray[i].resolve({ ...elementDataArray[i].mouseState })
        elementDataArray[i].resolve = null as any
    }

    globalMouseState.movementX = globalMouseState.movementY = 0
    elementDataArray.length = 0
}

let observer: MutationObserver

export const activate = () => {
    active = true

    document.addEventListener('pointerenter', globalMouseEventListener)
    document.addEventListener('pointerleave', globalMouseEventListener)
    document.addEventListener('pointerdown', globalMouseEventListener)
    document.addEventListener('pointerup', globalMouseEventListener)
    document.addEventListener('pointermove', globalMouseEventListener)

    observer = new MutationObserver(mutations => {
        for (let i = 0; i < mutations.length; i++) {
            for (let j = 0; j < mutations[i].removedNodes.length; j++) {
                if (mutations[i].removedNodes[j] instanceof Element) removeElement(mutations[i].removedNodes[j] as Element)
            }
        }
    })
}

export const deactivate = () => {
    active = false

    globalMouseState.button0 = false
    globalMouseState.button1 = false
    globalMouseState.button2 = false
    globalMouseState.button3 = false
    globalMouseState.button4 = false
    globalMouseState.screenX = NaN
    globalMouseState.screenY = NaN
    globalMouseState.clientX = NaN
    globalMouseState.clientY = NaN
    globalMouseState.pageX = NaN
    globalMouseState.pageY = NaN
    globalMouseState.movementX = 0
    globalMouseState.movementY = 0

    document.removeEventListener('pointerenter', globalMouseEventListener)
    document.removeEventListener('pointerleave', globalMouseEventListener)
    document.removeEventListener('pointerdown', globalMouseEventListener)
    document.removeEventListener('pointerup', globalMouseEventListener)
    document.removeEventListener('pointermove', globalMouseEventListener)

    for (const [element] of elementMap) {
        removeElement(element)
    }

    observer.disconnect()
}

export const getGlobalMouseState = () => {
    if (!globalMouseStatePromise) {
        globalMouseStatePromise = new Promise(globalMouseStatePromiseExecutor)

        if (!onRenderId) onRenderId = requestAnimationFrame(onRender)
    }

    return globalMouseStatePromise
}

export const addElement = (element: Element) => {
    if (!(element instanceof Element)) throw new TypeError

    if (elementMap.has(element)) return

    const elementData = {
        element,
        mouseState: {
            hover: false,
            offsetX: NaN,
            offsetY: NaN
        },
        promiseExecutor: elementMouseStatePromiseExecutor,
        promise: null,
        resolve: null as any,
        handleEvent: elementMouseEventListener
    }

    element.addEventListener('pointerenter', elementData)
    element.addEventListener('pointerleave', elementData)
    element.addEventListener('pointermove', elementData)

    elementMap.set(element, elementData)
}

export const removeElement = (element: Element) => {
    if (!(element instanceof Element)) throw new TypeError

    const elementData = elementMap.get(element)

    if (!elementData) return

    elementData.mouseState.hover = false
    elementData.mouseState.offsetX = NaN
    elementData.mouseState.offsetY = NaN

    element.removeEventListener('pointerenter', elementData)
    element.removeEventListener('pointerleave', elementData)
    element.removeEventListener('pointermove', elementData)

    elementMap.delete(element)
}

export const getElementMouseState = (element: Element) => {
    if (!(element instanceof Element)) throw new TypeError

    if (!active) throw new Error

    if (!elementMap.has(element)) throw new Error

    let elementData = elementMap.get(element) as ElementData

    if (!elementData.promise) {
        currentElementData = elementData
        elementData.promise = new Promise(elementMouseStatePromiseExecutor)

        if (!onRenderId) onRenderId = requestAnimationFrame(onRender)
    }

    return elementData.promise
}