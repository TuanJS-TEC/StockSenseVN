import { useEffect } from 'react';
import { CONSENT_VERSION } from '@stocksense/core/legal';
import { LEGAL_DOCS } from './legalText.js';

// Public: readable before registering and while signed in.
export function LegalPage({ path }) {
  const doc = LEGAL_DOCS[path];
  useEffect(() => { document.title = `${doc.title} · StockSense VN`; }, [doc]);
  return <div className="legal">
    <main>
      <nav aria-label="Văn bản pháp lý">
        <a href="/">StockSense VN</a>
        {Object.entries(LEGAL_DOCS).filter(([other]) => other !== path).map(([other, { title }]) => <a key={other} href={other}>{title}</a>)}
      </nav>
      <h1>{doc.title}</h1>
      <p className="muted">Phiên bản {CONSENT_VERSION}</p>
      {doc.sections.map(({ heading, blocks }) => <section key={heading}>
        <h2>{heading}</h2>
        {blocks.map((block) => Array.isArray(block)
          ? <ul key={block[0]}>{block.map((item) => <li key={item}>{item}</li>)}</ul>
          : <p key={block}>{block}</p>)}
      </section>)}
    </main>
  </div>;
}
