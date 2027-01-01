using System.Collections.Generic;
using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Parry timing window + i-frame management. While blocking, a short window
    /// is open; if an enemy attack lands in that window, it is parried (enemy
    /// staggered, player unharmed). Outside the window, blocking only reduces
    /// damage and drains stamina.
    ///
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class ParrySystem : MonoBehaviour
    {
        [SerializeField] private float parryWindowStart = 0.05f;
        [SerializeField] private float parryWindowEnd = 0.28f;
        [SerializeField] private float blockWindowDuration = 0.55f;
        [SerializeField] private float iFrameDuration = 0.3f;
        [SerializeField] private float staggerDamageOnParry = 55f;

        private float _blockTimer;
        private bool _isBlocking;
        private bool _hasParried;
        private float _iFrameTimer;

        // Track incoming enemy attacks that should be considered for parry
        private readonly List<EnemyAttackHit> _pendingIncoming = new List<EnemyAttackHit>();

        public bool IsBlocking => _isBlocking;
        public bool HasIFrames => _iFrameTimer > 0f;
        public bool InParryWindow => _isBlocking && !_hasParried &&
            _blockTimer >= parryWindowStart && _blockTimer <= parryWindowEnd;

        /// <summary>Enter a block; the parry window opens after <see cref="parryWindowStart"/>.</summary>
        public void EnterBlockWindow()
        {
            _isBlocking = true;
            _hasParried = false;
            _blockTimer = 0f;
        }

        /// <summary>Exit block (called when block is released or stamina runs out).</summary>
        public void ExitBlock()
        {
            _isBlocking = false;
            _hasParried = false;
        }

        /// <summary>Grant invulnerability frames (used by dodge).</summary>
        public void GrantIFrames(float duration)
        {
            _iFrameTimer = Mathf.Max(_iFrameTimer, duration);
        }

        private void Update()
        {
            if (_iFrameTimer > 0f) _iFrameTimer -= Time.deltaTime;
            if (_isBlocking)
            {
                _blockTimer += Time.deltaTime;
                if (_blockTimer > blockWindowDuration)
                {
                    // Block window expired
                    ExitBlock();
                }
            }
        }

        /// <summary>
        /// Register an incoming enemy attack. If the player is in the parry window,
        /// the attack is parried. Otherwise returns false (caller applies normal damage).
        /// </summary>
        public bool TryParry(EnemyAttackHit incoming)
        {
            if (_iFrameTimer > 0f) return true;   // dodging — invulnerable
            if (!_isBlocking) return false;
            if (_hasParried) return false;
            if (_blockTimer < parryWindowStart || _blockTimer > parryWindowEnd) return false;

            // Successful parry!
            _hasParried = true;
            incoming.Parried();
            return true;
        }

        /// <summary>Stagger damage dealt when a parry succeeds.</summary>
        public float StaggerDamage => staggerDamageOnParry;
    }
}
