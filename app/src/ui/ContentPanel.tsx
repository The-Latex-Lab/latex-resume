// SPDX-License-Identifier: AGPL-3.0-only
// Layer 1 of the editor: the content form. Contact details, then one group per section.
// One group is open at a time, so the form never becomes a long scroll.

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Entry, EntriesSection, Resume, Section } from '../model/types.ts';
import { SECTION_CHOICES, entryLabels, move, newEntry, newId } from '../model/store.ts';
import { ConfirmDialog, Menu, TextArea, TextField, useSettled } from './fields.tsx';
import type { MenuItem } from './fields.tsx';
import { track } from '../analytics.ts';
import {
  IconBriefcase,
  IconCap,
  IconChevronRight,
  IconDown,
  IconDuplicate,
  IconEllipsis,
  IconEye,
  IconEyeOff,
  IconFolder,
  IconList,
  IconParagraph,
  IconPlus,
  IconPlusCircle,
  IconSparkle,
  IconTrash,
  IconUp,
  IconWrench,
} from './icons.tsx';

type Update = (change: (draft: Resume) => void) => void;

/** A removal waiting for the person's yes. */
interface Pending {
  title: string;
  message: string;
  confirmLabel: string;
  run: () => void;
}
type Ask = (pending: Pending) => void;

/** True when a section holds anything the person typed: removing it then asks first. */
function sectionHasContent(section: Section): boolean {
  switch (section.kind) {
    case 'entries':
      return section.items.some(entryHasContent);
    case 'skills':
      return section.groups.some(g => g.label.trim() !== '' || g.items.trim() !== '');
    case 'list':
      return section.items.some(i => i.trim() !== '');
    case 'summary':
      return section.text.trim() !== '';
  }
}

function entryHasContent(entry: Entry): boolean {
  return [entry.title, entry.subtitle, entry.location, entry.date, ...entry.bullets].some(t => t.trim() !== '');
}

interface Props {
  resume: Resume;
  update: Update;
}

const CHOICE_ICONS: Record<string, ComponentChildren> = {
  experience: <IconBriefcase size={18} />,
  education: <IconCap size={18} />,
  projects: <IconFolder size={18} />,
  skills: <IconWrench size={18} />,
  summary: <IconParagraph size={18} />,
  list: <IconList size={18} />,
  generic: <IconSparkle size={18} />,
};

interface PanelProps extends Props {
  /** Which group is open: 'contact', a section id, or null for none. */
  open: string | null;
  onOpen: (id: string | null) => void;
}

export function ContentPanel({ resume, update, open, onOpen }: PanelProps) {
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const toggle = (id: string) => onOpen(open === id ? null : id);

  const sectionAt = (draft: Resume, id: string) => draft.sections.find(s => s.id === id);

  return (
    <div class="panel-body">
      <Group id="contact" title="Contact" meta={resume.basics.name ? '' : 'Start here'} open={open === 'contact'} onToggle={() => toggle('contact')}>
        <Contact resume={resume} update={update} />
      </Group>

      {resume.sections.map((section, index) => {
        const items: MenuItem[] = [
          {
            key: 'visible',
            label: section.visible ? 'Hide on the resume' : 'Show on the resume',
            icon: section.visible ? <IconEyeOff /> : <IconEye />,
            onSelect: () => update(d => { const s = sectionAt(d, section.id); if (s) s.visible = !s.visible; }),
          },
          { key: 'up', label: 'Move up', icon: <IconUp />, disabled: index === 0, onSelect: () => update(d => { d.sections = move(d.sections, index, -1); }) },
          { key: 'down', label: 'Move down', icon: <IconDown />, disabled: index === resume.sections.length - 1, onSelect: () => update(d => { d.sections = move(d.sections, index, 1); }) },
          { key: 'line', divider: true },
          {
            key: 'remove',
            label: 'Remove section',
            icon: <IconTrash />,
            danger: true,
            onSelect: () => {
              const remove = () => {
                update(d => { d.sections = d.sections.filter(s => s.id !== section.id); });
                if (open === section.id) onOpen(null);
              };
              // A whole section is a lot to lose to one wrong choice: ask first when it has content.
              if (!sectionHasContent(section)) return remove();
              setPending({
                title: 'Remove this section?',
                message: `"${section.title || 'Untitled section'}" and everything in it will be removed from your resume.`,
                confirmLabel: 'Remove section',
                run: remove,
              });
            },
          },
        ];
        return (
          <Group
            key={section.id}
            id={section.id}
            title={section.title || 'Untitled section'}
            meta={sectionMeta(section)}
            hidden={!section.visible}
            open={open === section.id}
            onToggle={() => toggle(section.id)}
            menu={<Menu label={`More actions for ${section.title || 'this section'}`} trigger={<IconEllipsis size={18} />} items={items} width={220} />}
          >
            <TextField label="Section heading" value={section.title} onChange={v => update(d => { const s = sectionAt(d, section.id); if (s) s.title = v; })} />
            <SectionBody section={section} update={update} ask={setPending} />
          </Group>
        );
      })}

      <div class={'adder' + (adding ? ' is-open' : '')}>
        {adding ? (
          <div class="adder__sheet" role="group" aria-label="Choose a section to add">
            <div class="adder__head">
              <span class="adder__title">Add a section</span>
              <button type="button" class="text-btn" onClick={() => setAdding(false)}>Cancel</button>
            </div>
            <ul class="adder__list">
              {SECTION_CHOICES.map(choice => (
                <li key={choice.key}>
                  <button
                    type="button"
                    class="adder__item"
                    onClick={() => {
                      const section = choice.make();
                      track('resume_section_add', { kind: choice.key });
                      update(d => { d.sections.push(section); });
                      onOpen(section.id);
                      setAdding(false);
                    }}
                  >
                    <span class="adder__icon">{CHOICE_ICONS[choice.key]}</span>
                    <span class="adder__text">
                      <span class="adder__label">{choice.label}</span>
                      <span class="adder__hint">{choice.hint}</span>
                    </span>
                    <span class="adder__plus"><IconPlus /></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <button type="button" class="btn btn--tinted btn--block" onClick={() => setAdding(true)}>
            <IconPlus /> Add a section
          </button>
        )}
      </div>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ''}
        message={pending?.message ?? ''}
        confirmLabel={pending?.confirmLabel ?? 'Remove'}
        danger
        onConfirm={() => {
          pending?.run();
          setPending(null);
        }}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}

function sectionMeta(section: Section): string {
  switch (section.kind) {
    case 'entries': {
      const n = section.items.length;
      return n === 1 ? '1 entry' : `${n} entries`;
    }
    case 'skills': {
      const n = section.groups.length;
      return n === 1 ? '1 row' : `${n} rows`;
    }
    case 'list': {
      const n = section.items.filter(i => i.trim()).length;
      return n === 1 ? '1 item' : `${n} items`;
    }
    case 'summary': {
      const words = section.text.trim().split(/\s+/).filter(Boolean).length;
      return words === 1 ? '1 word' : `${words} words`;
    }
  }
}

interface GroupProps {
  id: string;
  title: string;
  meta: string;
  open: boolean;
  hidden?: boolean;
  onToggle: () => void;
  menu?: ComponentChildren;
  children: ComponentChildren;
}

/** A rounded white group with a header that opens and closes it. */
function Group({ id, title, meta, open, hidden, onToggle, menu, children }: GroupProps) {
  const bodyId = `group-${id}`;
  const settled = useSettled(open);
  return (
    <section class={'group' + (open ? ' is-open' : '') + (settled ? ' is-settled' : '') + (hidden ? ' is-hidden' : '')}>
      <div class="group__head">
        <button type="button" class="group__toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
          <span class="group__marker" aria-hidden="true" />
          <span class="group__title">{title}</span>
          {hidden ? <span class="tag">Hidden</span> : null}
          <span class="group__meta">{meta}</span>
          {menu ? <span class="group__gap" aria-hidden="true" /> : null}
          <span class="group__chevron" aria-hidden="true"><IconChevronRight size={14} /></span>
        </button>
        {menu ? <div class="group__menu">{menu}</div> : null}
      </div>
      <div class="group__body" id={bodyId} inert={!open} aria-hidden={!open}>
        <div class="group__inner">
          <div class="group__content">{children}</div>
        </div>
      </div>
    </section>
  );
}

function Contact({ resume, update }: Props) {
  const b = resume.basics;
  return (
    <>
      <TextField label="Full name" value={b.name} autocomplete="name" onChange={v => update(d => { d.basics.name = v; })} />
      <TextField label="Headline" value={b.headline} placeholder="Optional. For example: Software Engineer" onChange={v => update(d => { d.basics.headline = v; })} />
      <div class="field-grid">
        <TextField label="Email" type="email" value={b.email} autocomplete="email" onChange={v => update(d => { d.basics.email = v; })} />
        <TextField label="Phone" type="tel" value={b.phone} autocomplete="tel" onChange={v => update(d => { d.basics.phone = v; })} />
      </div>
      <TextField label="Location" value={b.location} placeholder="City, Country" onChange={v => update(d => { d.basics.location = v; })} />

      <div class="subhead">
        <span class="subhead__title">Links</span>
        <span class="subhead__hint">LinkedIn, GitHub, your site</span>
      </div>
      {b.links.map((link, i) => (
        <div class="row" key={link.id}>
          <div class="field-grid">
            <TextField label="Shown as" value={link.label} placeholder="linkedin.com/in/you" onChange={v => update(d => { d.basics.links[i].label = v; })} />
            <TextField label="Web address" type="url" value={link.url} placeholder="https://" onChange={v => update(d => { d.basics.links[i].url = v; })} />
          </div>
          <button type="button" class="icon-btn icon-btn--danger" aria-label="Remove this link" title="Remove this link" onClick={() => update(d => { d.basics.links.splice(i, 1); })}>
            <IconTrash />
          </button>
        </div>
      ))}
      <button type="button" class="text-btn" onClick={() => update(d => { d.basics.links.push({ id: newId('l'), label: '', url: '' }); })}>
        <IconPlusCircle size={18} /> Add a link
      </button>
    </>
  );
}

function SectionBody({ section, update, ask }: { section: Section; update: Update; ask: Ask }) {
  const patch = <S extends Section>(change: (s: S) => void) =>
    update(d => {
      const s = d.sections.find(x => x.id === section.id);
      if (s) change(s as S);
    });

  switch (section.kind) {
    case 'summary':
      return <TextArea label="Text" rows={5} value={section.text} hint="Two or three sentences work best. Leave a blank line to start a new paragraph." onChange={v => patch<Extract<Section, { kind: 'summary' }>>(s => { s.text = v; })} />;
    case 'list':
      return (
        <TextArea
          label="Items, one per line"
          rows={Math.max(3, section.items.length + 1)}
          value={section.items.join('\n')}
          hint="Formatting: **bold**, *italic*, [text](https://link)"
          onChange={v => patch<Extract<Section, { kind: 'list' }>>(s => { s.items = v.split('\n'); })}
        />
      );
    case 'skills':
      return (
        <>
          {section.groups.map((group, i) => (
            <div class="row" key={group.id}>
              <div class="field-grid field-grid--skills">
                <TextField label="Group" value={group.label} placeholder="Languages" onChange={v => patch<Extract<Section, { kind: 'skills' }>>(s => { s.groups[i].label = v; })} />
                <TextField label="Skills" value={group.items} placeholder="Python, Go, SQL" onChange={v => patch<Extract<Section, { kind: 'skills' }>>(s => { s.groups[i].items = v; })} />
              </div>
              <button type="button" class="icon-btn icon-btn--danger" aria-label="Remove this row" title="Remove this row" onClick={() => patch<Extract<Section, { kind: 'skills' }>>(s => { s.groups.splice(i, 1); })}>
                <IconTrash />
              </button>
            </div>
          ))}
          <button type="button" class="text-btn" onClick={() => patch<Extract<Section, { kind: 'skills' }>>(s => { s.groups.push({ id: newId('g'), label: '', items: '' }); })}>
            <IconPlusCircle size={18} /> Add a row
          </button>
        </>
      );
    case 'entries':
      return <Entries section={section} patch={patch} ask={ask} />;
  }
}

function Entries({ section, patch, ask }: { section: EntriesSection; patch: (change: (s: EntriesSection) => void) => void; ask: Ask }) {
  const [openEntry, setOpenEntry] = useState<string | null>(section.items[0]?.id ?? null);
  const labels = entryLabels(section.variant);
  const showLocation = section.variant !== 'projects';

  return (
    <>
      <div class="entries">
        {section.items.map((entry: Entry, i: number) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            open={openEntry === entry.id}
            onToggle={() => setOpenEntry(openEntry === entry.id ? null : entry.id)}
            placeholderTitle={`New ${labels.title.toLowerCase()}`}
            menu={[
              { key: 'up', label: 'Move up', icon: <IconUp />, disabled: i === 0, onSelect: () => patch(s => { s.items = move(s.items, i, -1); }) },
              { key: 'down', label: 'Move down', icon: <IconDown />, disabled: i === section.items.length - 1, onSelect: () => patch(s => { s.items = move(s.items, i, 1); }) },
              {
                key: 'copy',
                label: 'Duplicate',
                icon: <IconDuplicate />,
                onSelect: () => {
                  const copy: Entry = { ...entry, id: newId('e'), bullets: entry.bullets.slice() };
                  patch(s => { s.items.splice(i + 1, 0, copy); });
                  setOpenEntry(copy.id);
                },
              },
              { key: 'line', divider: true },
              {
                key: 'remove',
                label: 'Remove entry',
                icon: <IconTrash />,
                danger: true,
                onSelect: () => {
                  const remove = () => patch(s => { s.items = s.items.filter(x => x.id !== entry.id); });
                  if (!entryHasContent(entry)) return remove();
                  const name = [entry.title, entry.subtitle].filter(Boolean).join(', ');
                  ask({ title: 'Remove this entry?', message: `"${name || 'This entry'}" will be removed from the section.`, confirmLabel: 'Remove entry', run: remove });
                },
              },
            ]}
          >
            <TextField label={labels.title} value={entry.title} placeholder={labels.titleHint} onChange={v => patch(s => { s.items[i].title = v; })} />
            <TextField label={labels.subtitle} value={entry.subtitle} placeholder={labels.subtitleHint} onChange={v => patch(s => { s.items[i].subtitle = v; })} />
            <div class="field-grid">
              <TextField label={labels.date} value={entry.date} placeholder="Jan 2024 -- Present" onChange={v => patch(s => { s.items[i].date = v; })} />
              {showLocation ? <TextField label={labels.location} value={entry.location} placeholder="City, Country" onChange={v => patch(s => { s.items[i].location = v; })} /> : null}
            </div>
            <TextArea
              label="Bullet points, one per line"
              rows={Math.max(3, entry.bullets.length + 1)}
              value={entry.bullets.join('\n')}
              placeholder="Start with a verb and add a number. For example: Cut page load time from 4.2 s to 1.1 s"
              hint="Formatting: **bold**, *italic*, [text](https://link)"
              onChange={v => patch(s => { s.items[i].bullets = v.split('\n'); })}
            />
          </EntryRow>
        ))}
      </div>
      <button
        type="button"
        class="text-btn"
        onClick={() => {
          const entry = newEntry();
          patch(s => { s.items.push(entry); });
          setOpenEntry(entry.id);
        }}
      >
        <IconPlusCircle size={18} /> Add an entry
      </button>
    </>
  );
}

interface EntryRowProps {
  entry: Entry;
  open: boolean;
  onToggle: () => void;
  placeholderTitle: string;
  menu: MenuItem[];
  children: ComponentChildren;
}

function EntryRow({ entry, open, onToggle, placeholderTitle, menu, children }: EntryRowProps) {
  const settled = useSettled(open);
  const heading = [entry.title, entry.subtitle].filter(Boolean).join(', ');
  return (
    <div class={'entry' + (open ? ' is-open' : '') + (settled ? ' is-settled' : '')}>
      <div class="entry__head">
        <button type="button" class="entry__toggle" aria-expanded={open} onClick={onToggle}>
          <span class="entry__chevron" aria-hidden="true"><IconChevronRight size={13} /></span>
          <span class="entry__titles">
            <span class={'entry__title' + (heading ? '' : ' is-empty')}>{heading || placeholderTitle}</span>
            {entry.date ? <span class="entry__date">{entry.date.replace(/--/g, '-')}</span> : null}
          </span>
        </button>
        <Menu label={`More actions for ${heading || 'this entry'}`} trigger={<IconEllipsis size={18} />} items={menu} width={200} />
      </div>
      <div class="entry__body" inert={!open} aria-hidden={!open}>
        <div class="entry__inner">
          <div class="entry__content">{children}</div>
        </div>
      </div>
    </div>
  );
}
