import { motion } from 'framer-motion';

const EASE = [0.22, 1, 0.36, 1] as const;

export function Scene2() {
  return (
    <motion.section
      className="film-scene event-stage"
      initial={{ opacity: 0, scale: 1.06 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.1, transition: { duration: 0.42 } }}
      transition={{ duration: 0.58, ease: EASE }}
    >
      <motion.div className="event-ghost" initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2, duration: 0.7 }}>
        WORKSHOPS
      </motion.div>
      <motion.article
        className="event-panel"
        initial={{ opacity: 0, x: -90, rotateY: -14, scale: 0.92 }}
        animate={{ opacity: 1, x: 0, rotateY: 0, scale: 1 }}
        transition={{ delay: 0.12, duration: 0.72, ease: EASE }}
      >
        <div className="event-panel-top">
          <strong>Upcoming workshops</strong>
          <span className="event-badge">LIVE EVENT</span>
        </div>
        <motion.h2 className="event-title" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7, duration: 0.45 }}>
          Practical Coaching Skills
        </motion.h2>
        <motion.div className="event-meta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.92 }}>
          Workshop · 18 June · Manchester
        </motion.div>
        <div className="event-info">
          <div>
            <div className="seat-count">12 <small>/ 16 registered</small></div>
            <div className="seat-dots">
              {Array.from({ length: 16 }).map((_, i) => (
                <motion.i
                  key={i}
                  className={i < 12 ? 'filled' : ''}
                  initial={{ scale: 0.25, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 1.1 + i * 0.07, duration: 0.2, ease: [0.28, 1.6, 0.5, 1] }}
                />
              ))}
            </div>
          </div>
          <div className="text-right">
            <span className="scene-kicker" style={{ color: '#839494' }}>Bookings</span>
            <div className="mt-2 text-[2.2vmin] font-semibold text-[#378c70]">12 confirmed</div>
          </div>
        </div>
        <motion.div className="absolute left-[5vmin] right-[5vmin] bottom-[2.7vmin] h-[1px] bg-[#e3e9e5]" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 2.4, duration: 0.5 }} />
      </motion.article>
      <motion.aside
        className="event-date"
        initial={{ opacity: 0, x: 40, rotate: 5 }}
        animate={{ opacity: 1, x: 0, rotate: 0 }}
        transition={{ delay: 0.85, duration: 0.55, ease: EASE }}
      >
        <span>Next date</span>
        <strong>18<br />JUN</strong>
        <div className="mt-[1.6vmin] text-[1.45vmin] text-[#a8bcb5]">Manchester</div>
      </motion.aside>
      <motion.p className="event-note" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 3.15, duration: 0.4 }}>
        Create once.<br /><b>Keep the details together.</b>
      </motion.p>
      <motion.div
        className="absolute right-[22%] bottom-[15%] w-[5.7vmin] h-[5.7vmin] rounded-full border border-[#39ba8f] bg-[#e8f6ee] text-[#208363] grid place-items-center font-mono text-[1.5vmin]"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 4.7, duration: 0.34, ease: [0.28, 1.5, 0.5, 1] }}
      >
        12
      </motion.div>
    </motion.section>
  );
}
