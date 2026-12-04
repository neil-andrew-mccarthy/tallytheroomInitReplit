import { motion } from 'framer-motion';
import tallyLogo from '@assets/tallytheroom-logo.svg';

const EASE = [0.22, 1, 0.36, 1] as const;

export function Scene5() {
  return (
    <motion.section
      className="film-scene ending-stage"
      initial={{ opacity: 0, scale: 1.02 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.24 } }}
      transition={{ duration: 0.5, ease: EASE }}
    >
      <div className="ending-orbit">
        <motion.svg className="orbit-path" viewBox="0 0 500 500" aria-hidden="true">
          <motion.path d="M250 42 C378 38 450 131 442 250 C435 365 350 448 250 448 C132 448 45 367 54 250 C62 137 136 50 250 42Z" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.3, duration: 1.15, ease: EASE }} />
        </motion.svg>
        <motion.div className="orbit-word events" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.57, duration: 0.35 }}>Events.</motion.div>
        <motion.div className="orbit-word people" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.92, duration: 0.35 }}>People.</motion.div>
        <motion.div className="orbit-word followups" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.27, duration: 0.35 }}>Follow-ups.</motion.div>
        <motion.div className="orbit-word revenue" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.62, duration: 0.35 }}>Revenue.</motion.div>
      </div>
      <motion.div className="ending-lockup" initial={{ opacity: 0, x: -26, scale: 0.94 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ delay: 2.28, duration: 0.58, ease: EASE }}>
        <img className="ending-logo" src={tallyLogo} alt="" />
        <span className="ending-name">TallyTheRoom</span>
      </motion.div>
      <motion.p className="ending-line" initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 3.03, duration: 0.45 }}>
        A clearer way to run training events.
      </motion.p>
      <motion.div className="absolute left-[13.5%] top-[62%] w-[36%] h-px bg-[#cfdfd8] origin-left" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 2.4, duration: 0.52, ease: EASE }} />
      <motion.div className="closing-mark" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 5.23, duration: 0.45 }}>
        <i /><i /><i />
      </motion.div>
      <motion.div className="absolute left-[7.5%] top-[9%] text-[#94a6a4] scene-kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 4.15 }}>
        Every part, connected.
      </motion.div>
    </motion.section>
  );
}
