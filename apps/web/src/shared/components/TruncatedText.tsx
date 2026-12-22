import { Tooltip, TooltipTrigger, TooltipContent } from './ui';
export function TruncatedText({ text, lines = 1 }: { text: string; lines?: 1 | 2 }) {
  return <Tooltip>
    <TooltipTrigger asChild>
      <span tabIndex={0} className={lines === 2 ? 'vendor-name' : 'inline-block max-w-[14ch] truncate align-middle'}
        onClick={event => event.stopPropagation()}>{text}</span>
    </TooltipTrigger>
    <TooltipContent className="break-words">{text}</TooltipContent>
  </Tooltip>;
}
