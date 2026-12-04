import { motion } from 'framer-motion';

const EASE = [0.22, 1, 0.36, 1] as const;

export function Scene4() {
  return (
    <motion.section
      className="film-scene follow-stage"
      initial={{ opacity: 0, scale: 1.045 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.075, transition: { duration: 0.4 } }}
      transition={{ duration: 0.55, ease: EASE }}
    >
      <div className="follow-grid" />
      <motion.span className="follow-kicker scene-kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}>
        Keep the next step moving
      </motion.span>
      <motion.h2 className="follow-headline" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.55, ease: EASE }}>
        Don’t let the next step get lost.
      </motion.h2>
      <motion.article className="follow-card" initial={{ opacity: 0, x: -35, scale: 0.94 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ delay: 0.72, duration: 0.55, ease: EASE }}>
        <div className="follow-card-top">
          <span>FOLLOW-UP</span>
          <motion.span className="check-ring" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.8, duration: 0.32, ease: [0.28, 1.5, 0.5, 1] }}>✓</motion.span>
        </div>
        <p>Samira Patel</p>
        <motion.div className="mt-[1.4vmin] text-[1.6vmin] text-[#9eb8b2]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.05 }}>
          <span>Follow-up due</span>
        </motion.div>
        <motion.div className="mt-[1.2vmin] text-[1.55vmin] text-[#79d0b0]" initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.05, duration: 0.34 }}>
          Sent · 2 days after workshop
        </motion.div>
      </motion.article>
      <motion.div className="absolute left-[49%] top-[59%] w-[15%] h-[2px] bg-[#39ba8f] origin-left" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 2.25, duration: 0.46, ease: EASE }} />
      <motion.article className="revenue-card" initial={{ opacity: 0, x: 70, rotateY: -10 }} animate={{ opacity: 1, x: 0, rotateY: 0 }} transition={{ delay: 2.48, duration: 0.62, ease: EASE }}>
        <span className="scene-kicker">Event revenue</span>
        <motion.strong className="revenue-value" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 3.05, duration: 0.48 }}>
          £2,340
        </motion.strong>
        <span className="revenue-caption">Bookings this month · illustrative</span>
        <svg className="revenue-chart" viewBox="0 0 300 150" preserveAspectRatio="none" aria-hidden="true">
          <motion.path className="chart-fill" d="M0 130 L0 110 L54 96 L101 105 L148 65 L199 78 L246 35 L300 12 L300 150 L0 150 Z" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3.7 }} />
          <motion.path className="chart-line" d="M0 110 L54 96 L101 105 L148 65 L199 78 L246 35 L300 12" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 3.52, duration: 0.85, ease: EASE }} />
        </svg>
        <div className="chart-months"><span>APR</span><span>MAY</span><span>JUN</span></div>
      </motion.article>
      <motion.span className="follow-foot" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 4.15 }}>
        From the next note to the numbers.
      </motion.span>
    </motion.section>
  );
}
