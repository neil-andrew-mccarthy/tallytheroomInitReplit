import { motion } from 'framer-motion';

const EASE = [0.22, 1, 0.36, 1] as const;
const PEOPLE = [
  { initials: 'SP', name: 'Samira Patel', tag: 'ATTENDEE', detail: 'Practical Coaching Skills' },
  { initials: 'OC', name: 'Owen Clarke', tag: 'RETURNING CONTACT', detail: 'Workshop · 12 March' },
  { initials: 'AT', name: 'Ava Thompson', tag: 'ENQUIRY', detail: 'Interested in next date' },
];

export function Scene3() {
  return (
    <motion.section
      className="film-scene people-stage"
      initial={{ opacity: 0, scale: 1.035 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.07, transition: { duration: 0.42 } }}
      transition={{ duration: 0.55, ease: EASE }}
    >
      <motion.div className="people-board">
        {PEOPLE.map((person, i) => (
          <motion.div
            className="people-row"
            key={person.name}
            initial={{ opacity: 0, x: -35, y: 16 }}
            animate={{ opacity: 1, x: i * 5, y: 0 }}
            transition={{ delay: 0.24 + i * 0.4, duration: 0.43, ease: EASE }}
          >
            <span className="person-initial">{person.initials}</span>
            <span className="person-copy">
              <strong>{person.name}</strong>
              <small>{person.detail}</small>
            </span>
            <span className="people-tag">{person.tag}</span>
          </motion.div>
        ))}
      </motion.div>
      <motion.div
        className="contact-card"
        initial={{ opacity: 0, scale: 0.76, x: -25, rotate: -5 }}
        animate={{ opacity: 1, scale: 1, x: 0, rotate: 0 }}
        transition={{ delay: 1.8, duration: 0.7, ease: EASE }}
      >
        <div className="contact-top">
          <span className="person-initial">SP</span>
          <div><strong>Samira Patel</strong><small>ATTENDEE · CONTACT</small></div>
        </div>
        <div className="contact-history">
          LAST EVENT
          <b>Practical Coaching Skills</b>
          <span>18 June · Registered</span>
        </div>
      </motion.div>
      <motion.div
        className="connector"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ delay: 3.4, duration: 1.4, ease: EASE }}
      />
      <motion.aside className="people-heading" initial={{ opacity: 0, x: 32 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6, duration: 0.55, ease: EASE }}>
        <span className="scene-kicker">One connected view</span>
        <h2>People,<br />not just<br />bookings.</h2>
        <p className="people-support">Keep every attendee and contact close to the event.</p>
      </motion.aside>
      <motion.span className="absolute bottom-[9%] left-[7%] scene-kicker text-[#7b9994]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 4.15 }}>
        Attendees · Enquiries · Returning contacts
      </motion.span>
    </motion.section>
  );
}
