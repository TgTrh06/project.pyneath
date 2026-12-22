import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
export function PdfPage({ url, page, onReady, onPages, onFailure }: {
    url: string;
    page: number;
    onReady: (rotation: number) => void;
    onPages: (n: number) => void;
    onFailure: () => void;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
    const [width, setWidth] = useState(600);
    useEffect(() => {
        let disposed = false;
        let destroy: (() => void) | undefined;
        void import('pdfjs-dist').then(async (lib) => {
            if (disposed)
                return;
            lib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
            const task = lib.getDocument({ url, withCredentials: true });
            destroy = () => { void task.destroy(); };
            const loaded = await task.promise;
            if (!disposed) {
                setPdf(loaded);
                onPages(loaded.numPages);
            }
        }).catch(() => { if (!disposed)
            onFailure(); });
        return () => { disposed = true; destroy?.(); };
    }, [url, onPages, onFailure]);
    useEffect(() => {
        const parent = canvas.current?.parentElement;
        if (!parent)
            return;
        const observer = new ResizeObserver(entries => setWidth(Math.max(1, entries[0].contentRect.width)));
        observer.observe(parent);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        if (!pdf)
            return;
        let disposed = false;
        let cancel: (() => void) | undefined;
        void pdf.getPage(page).then(async (source) => {
            if (disposed || !canvas.current)
                return;
            const view = source.getViewport({ scale: 1 });
            const viewport = source.getViewport({ scale: width / view.width });
            const output = Math.min(window.devicePixelRatio || 1, 2);
            const node = canvas.current;
            node.width = Math.ceil(viewport.width * output);
            node.height = Math.ceil(viewport.height * output);
            const context = node.getContext('2d');
            if (!context)
                throw Error('Canvas unavailable');
            const render = source.render({ canvas: node, canvasContext: context, viewport, transform: [output, 0, 0, output, 0, 0] });
            cancel = () => render.cancel();
            await render.promise;
            if (!disposed)
                onReady(view.rotation);
        }).catch(() => { if (!disposed)
            onFailure(); });
        return () => { disposed = true; cancel?.(); };
    }, [pdf, page, width, onReady, onFailure]);
    return <canvas ref={canvas} role="img" aria-label={`Bản gốc PDF, trang ${page}`} className="block h-auto w-full bg-white"/>;
}
