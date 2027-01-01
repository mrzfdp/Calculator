using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Simple checkpoint save system using JSON persisted to persistentDataPath.
    /// Saves player stance, stamina, health, current checkpoint index, and
    /// custom data. ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class SaveSystem : MonoBehaviour
    {
        [SerializeField] private Checkpoint[] checkpoints;
        [SerializeField] private string saveFileName = "hinomori_save.json";

        public class SaveData
        {
            public int checkpointIndex;
            public float stamina;
            public int currentStance;
            public List<float> enemyStates = new List<float>();
            public float savedAt;
        }

        [System.Serializable]
        public class Checkpoint
        {
            public string name;
            public Vector3 position;
            public Vector3 rotation;
        }

        public Checkpoint[] Checkpoints => checkpoints;
        public int CurrentCheckpointIndex { get; private set; }

        private string _savePath;
        private SaveData _data;

        private void Awake()
        {
            _savePath = Path.Combine(Application.persistentDataPath, saveFileName);
            CurrentCheckpointIndex = 0;
            _data = new SaveData();
            _data.checkpointIndex = 0;
            _data.stamina = 100f;
            _data.currentStance = 0;
        }

        /// <summary>Save to the current checkpoint.</summary>
        public void Save()
        {
            if (checkpoints != null && CurrentCheckpointIndex >= 0 && CurrentCheckpointIndex < checkpoints.Length)
            {
                _data.checkpointIndex = CurrentCheckpointIndex;
            }

            var stamina = FindObjectOfType<PlayerStamina>();
            if (stamina != null) _data.stamina = stamina.Current;

            var stance = FindObjectOfType<PlayerStance>();
            if (stance != null) _data.currentStance = (int)stance.Current;

            _data.savedAt = Time.time;

            string json = JsonUtility.ToJson(_data, true);
            File.WriteAllText(_savePath, json);
            Debug.Log("[SaveSystem] Saved to " + _savePath);
        }

        /// <summary>Load the latest save. Returns false if none exists.</summary>
        public bool Load()
        {
            if (!File.Exists(_savePath)) return false;
            string json = File.ReadAllText(_savePath);
            _data = JsonUtility.FromJson<SaveData>(json);
            if (_data == null) return false;

            CurrentCheckpointIndex = Mathf.Clamp(_data.checkpointIndex, 0,
                checkpoints != null ? checkpoints.Length - 1 : 0);

            var stamina = FindObjectOfType<PlayerStamina>();
            if (stamina != null) stamina.Set(_data.stamina);

            var stance = FindObjectOfType<PlayerStance>();
            if (stance != null && _data.currentStance >= 0)
                stance.SwitchTo((HEnum.Stance)_data.currentStance);

            Debug.Log("[SaveSystem] Loaded from " + _savePath);
            return true;
        }

        /// <summary>Set the current checkpoint (called by checkpoint triggers).</summary>
        public void SetCheckpoint(int index)
        {
            if (checkpoints != null && index >= 0 && index < checkpoints.Length)
            {
                CurrentCheckpointIndex = index;
            }
        }

        /// <summary>Teleport player to the current checkpoint.</summary>
        public void WarpToCheckpoint()
        {
            if (checkpoints == null || CurrentCheckpointIndex < 0 || CurrentCheckpointIndex >= checkpoints.Length) return;
            var player = FindObjectOfType<PlayerCombat>()?.transform;
            if (player == null) return;
            player.position = checkpoints[CurrentCheckpointIndex].position;
            player.rotation = Quaternion.Euler(checkpoints[CurrentCheckpointIndex].rotation);
        }

        public void DeleteSave()
        {
            if (File.Exists(_savePath)) File.Delete(_savePath);
        }
    }
}
