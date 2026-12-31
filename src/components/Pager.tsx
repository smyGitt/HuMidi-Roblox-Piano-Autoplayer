import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { Button } from "./Button";

interface PagerProps {
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
}

export function Pager({ page, pageCount, onPage }: PagerProps) {
  return (
    <nav className="pager" aria-label="Pages">
      <Button variant="icon" subtle aria-label="Previous page" title="Previous page" disabled={page === 0} onClick={() => onPage(page - 1)}>
        <CaretLeftIcon weight="fill" />
      </Button>
      <span className="pager__status" role="status">
        Page {page + 1} of {pageCount}
      </span>
      <Button variant="icon" subtle aria-label="Next page" title="Next page" disabled={page === pageCount - 1} onClick={() => onPage(page + 1)}>
        <CaretRightIcon weight="fill" />
      </Button>
    </nav>
  );
}
