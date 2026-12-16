'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { InputGroup, InputGroupInput, InputGroupAddon, InputGroupButton } from './ui/input-group';
export function CatalogSearch({ initial, placeholder }: { initial: string; placeholder: string }) {
  const router = useRouter(),
    [term, setTerm] = useState(initial),
    root = useRef<HTMLDivElement>(null),
    lastSent = useRef(initial),
    submitted = useRef<string[]>([]);
  useEffect(() => {
    if (submitted.current.includes(initial)) {
      submitted.current = submitted.current.filter((v) => v !== initial);
      return;
    }
    if (initial !== lastSent.current) {
      lastSent.current = initial;
      setTerm(initial);
    }
  }, [initial]);
  useEffect(() => {
    const normalized = term.trim().slice(0, 100);
    if (normalized === lastSent.current) return;
    const timer = setTimeout(() => {
      const form = root.current?.closest('form');
      if (!form) return;
      const params = new URLSearchParams();
      new FormData(form).forEach((value, key) => {
        if (typeof value === 'string' && value.trim()) params.set(key, value.trim());
      });
      params.delete('page');
      lastSent.current = normalized;
      submitted.current = [...submitted.current.slice(-9), normalized];
      router.replace('/catalog?' + params.toString(), { scroll: false });
    }, 450);
    return () => clearTimeout(timer);
  }, [term, router]);
  return (
    <div ref={root} className="min-w-0 flex-1">
      <InputGroup>
        <InputGroupInput
          name="q"
          aria-label="بحث في السجلات"
          placeholder={placeholder}
          value={term}
          maxLength={100}
          onChange={(e) => setTerm(e.target.value)}
        />
        {term && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton type="button" size="icon-sm" aria-label="مسح البحث" onClick={() => setTerm('')}>
              <X />
            </InputGroupButton>
          </InputGroupAddon>
        )}
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            type="submit"
            aria-label="بحث"
            size="icon-sm"
            onClick={() => {
              lastSent.current = term.trim();
              submitted.current = [...submitted.current.slice(-9), term.trim()];
            }}
          >
            <Search />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
