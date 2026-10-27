import { useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const ZOOM_CLASSES = ['w-full', 'w-[150%]', 'w-[200%]', 'w-[300%]'];
export default function FigureViewer({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(0);
  return <>
    <Button variant="ghost" className="relative block h-auto w-full overflow-hidden rounded-lg border border-border p-0 hover:bg-transparent" aria-label="Enlarge diagram" onClick={() => { setZoom(0); setOpen(true); }}>
      <img src={src} alt={alt} className="block h-auto w-full max-w-full object-contain" />
      <Maximize2 className="absolute bottom-3 right-3 h-5 w-5 rounded bg-background/90 p-0.5 text-foreground" />
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex h-[100dvh] w-screen max-w-none flex-col gap-3 rounded-none p-4 sm:rounded-none" aria-describedby={undefined}>
        <div className="flex flex-wrap items-center gap-3 pr-8"><DialogTitle className="mr-auto text-base">{alt}</DialogTitle><div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(z => z - 1)}><ZoomOut className="h-4 w-4" /></Button>
          <span className="w-12 text-center text-sm">{[100, 150, 200, 300][zoom]}%</span>
          <Button variant="outline" size="icon" aria-label="Zoom in" disabled={zoom === 3} onClick={() => setZoom(z => z + 1)}><ZoomIn className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" aria-label="Reset zoom" onClick={() => setZoom(0)}><RotateCcw className="h-4 w-4" /></Button>
        </div></div>
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-lg border border-border bg-background">
          <div className={`flex min-h-full items-start justify-center ${ZOOM_CLASSES[zoom]}`}><img src={src} alt={alt} className={zoom === 0 ? 'max-h-full w-auto max-w-full object-contain' : 'w-full max-w-none object-contain'} /></div>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}