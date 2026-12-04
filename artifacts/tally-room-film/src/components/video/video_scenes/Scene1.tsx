import { motion } from 'framer-motion';

const EASE = [0.22, 1, 0.36, 1] as const;

export function Scene1() {
  return (
    <motion.section
      className="film-scene tally-stage"
      initial={{ opacity: 0, scale: 1.035 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.08, transition: { duration: 0.45 } }}
      transition={{ duration: 0.55, ease: EASE }}
    >
      <div className="tally-heading">
        <motion.span
          className="scene-kicker"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.72, duration: 0.36 }}
        >
          A better way to run training events
        </motion.span>
        <motion.h1
          className="tally-headline"
          initial={{ clipPath: 'inset(0 0 100% 0)' }}
          animate={{ clipPath: 'inset(0 0 0% 0)' }}
          transition={{ delay: 1.45, duration: 0.58, ease: EASE }}
        >
          Workshops, without the spreadsheets.
        </motion.h1>
        <motion.p
          className="tally-subline scene-copy"
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 2.15, duration: 0.4, ease: EASE }}
        >
          One place for the whole room.
        </motion.p>
      </div>
      <div className="tally-bars" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <motion.i
            key={i}
            initial={{ scaleY: 0, opacity: 0 }}
            animate={{ scaleY: 1, opacity: 1 }}
            transition={{ delay: 0.12 + i * 0.46, duration: 0.24, ease: [0.28, 1.6, 0.5, 1] }}
          />
        ))}
      </div>
      <motion.div
        className="slip one"
        initial={{ opacity: 0, x: 50, y: 24, rotate: -14 }}
        animate={{ opacity: 1, x: 0, y: 0, rotate: -7 }}
        transition={{ delay: 2.62, duration: 0.56, ease: EASE }}
      >
        <span className="slip-label">The next workshop</span>
        <h2>Build better<br />conversations.</h2>
        <div className="slip-footer"><span>18 Jun</span><span>12 places</span></div>
        <div className="slip-line"><i /></div>
      </motion.div>
      <motion.div
        className="slip two"
        initial={{ opacity: 0, x: 54, y: 30, rotate: 14 }}
        animate={{ opacity: 1, x: 0, y: 0, rotate: 4 }}
        transition={{ delay: 2.82, duration: 0.56, ease: EASE }}
      >
        <span className="slip-label">Registration</span>
        <h2>Every detail,<br />in its place.</h2>
        <div className="slip-footer"><span>Bookings</span><span>Contacts</span></div>
        <div className="slip-line"><i style={{ width: '61%' }} /></div>
      </motion.div>
      <motion.div
        className="slip three"
        initial={{ opacity: 0, x: 64, y: 34, rotate: 12 }}
        animate={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
        transition={{ delay: 3.04, duration: 0.62, ease: EASE }}
      >
        <span className="slip-label">Workshop event</span>
        <h2>Practical<br />Coaching Skills</h2>
        <div className="slip-footer"><span>18 June</span><span>Manchester</span></div>
        <div className="slip-line"><i /></div>
      </motion.div>
      <motion.span
        className="edge-caption"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 3.6 }}
      >
        Events · People · Follow-ups · Revenue
      </motion.span>
      <motion.div
        className="absolute inset-0 pointer-events-none"
        initial={{ scale: 1, opacity: 0 }}
        animate={{ scale: 1.8, opacity: [0, 0, 1] }}
        transition={{ delay: 5.02, duration: 0.7, ease: EASE }}
        style={{ background: 'radial-gradient(circle at 73% 62%, rgba(57,186,143,.16), transparent 37%)' }}
      />
    </motion.section>
  );
}
