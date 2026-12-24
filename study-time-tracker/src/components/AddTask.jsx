import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Button } from '../ui.jsx';

const readDraft = (key) => { try { return (key && localStorage.getItem(key)) || ''; } catch { return ''; } };
const writeDraft = (key, v) => { try { if (key) { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } } catch { /* optional */ } };

// The one "Add Task" control: section heading, button, and an input that exists only while adding.
// onAdd(name) resolves to the result of act(). draftKey keeps typed text across refreshes.
// ref.flush() saves any pending text and resolves false if that save failed.
export default forwardRef(function AddTask({ title, headingId, onAdd, draftKey }, ref) {
  const [value, setValue] = useState(() => readDraft(draftKey));
  const [open, setOpen] = useState(() => Boolean(readDraft(draftKey)));
  const [error, setError] = useState('');
  const pending = useRef(null); // blocks double submission before React re-renders
  const trigger = useRef(null);
  const input = useRef(null);

  const type = (v) => { setValue(v); writeDraft(draftKey, v); setError(''); };
  const close = () => { type(''); setOpen(false); setTimeout(() => trigger.current?.focus()); };
  const submit = () => {
    if (pending.current) return pending.current;
    const name = value.trim();
    if (!name) return Promise.resolve(false);
    pending.current = (async () => {
      const res = await onAdd(name);
      pending.current = null;
      if (res.ok) close();
      else { setError('We couldn’t save this task. Your text is still here, so you can try again.'); input.current?.focus(); }
      return res.ok;
    })();
    return pending.current;
  };
  useImperativeHandle(ref, () => ({ flush: () => (value.trim() ? submit() : Promise.resolve(true)) }));

  return (<>
    <div className="section-head">
      <h2 id={headingId} className="section-title">{title}</h2>
      <button type="button" ref={trigger} className="btn btn-quiet" onClick={() => (open ? input.current?.focus() : setOpen(true))}>+ Add Task</button>
    </div>
    {open && (
      <form className="add" onSubmit={(e) => { e.preventDefault(); submit(); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); if (!pending.current) close(); } }}>
        <input ref={input} autoFocus aria-label="New task" enterKeyHint="done" value={value} onChange={(e) => type(e.target.value)} />
        <Button type="submit" disabled={!value.trim()}>Add</Button>
        <Button variant="quiet" onClick={close}>Cancel</Button>
      </form>
    )}
    {error && <p className="error" role="alert">{error}</p>}
  </>);
});
