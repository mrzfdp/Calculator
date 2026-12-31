using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Represents a single incoming enemy attack that can be parried.
    /// Created by EnemyAI when an attack enters its active window. Exists for
    /// one frame (or until resolved by ParrySystem).
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class EnemyAttackHit : MonoBehaviour
    {
        private readonly System.Action _onResolved;
        private bool _resolved;

        public float Damage { get; }
        public Transform Source { get; }

        public EnemyAttackHit(float damage, Transform source, System.Action onResolved)
        {
            Damage = damage;
            Source = source;
            _onResolved = onResolved;
        }

        /// <summary>The attack was parried — no damage, stagger the attacker.</summary>
        public void Parried()
        {
            if (_resolved) return;
            _resolved = true;
            // Notify the AI via its health component to stagger
            if (Source != null)
            {
                var ai = Source.GetComponent<EnemyAI>();
                ai?.OnParried();
            }
            Resolve();
        }

        /// <summary>The attack landed normally — damage the player.</summary>
        public void Applied()
        {
            if (_resolved) return;
            _resolved = true;
            Resolve();
        }

        /// <summary>Missed / whiffed.</summary>
        public void Missed()
        {
            if (_resolved) return;
            _resolved = true;
            Resolve();
        }

        private void Resolve()
        {
            _onResolved?.Invoke();
        }
    }
}
