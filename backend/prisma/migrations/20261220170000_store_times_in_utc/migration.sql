-- Store times as the real moment they happened.
--
-- The API's database driver drops the time-zone offset from timestamps. With the server's time
-- zone set to Africa/Addis_Ababa, every time the API wrote was stored 3 hours early (and read back
-- 3 hours late, so screens looked right). The API now talks to the database in UTC; this moves
-- the times it wrote earlier to the right moment.
--
-- Only when the server's time zone is not UTC (where the shift happened); a no-op otherwise.
-- Left alone: reference_counter.updated_at (the database itself sets it) and audit_log, which is
-- append-only (a trigger refuses changes); its earlier entries keep their 3-hour-early times.
DO $$
DECLARE
  zone text := current_setting('TimeZone');
BEGIN
  IF zone IN ('UTC', 'Etc/UTC', 'GMT', 'Etc/GMT', 'Z') THEN
    RETURN;
  END IF;
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'category', 'created_at', 'created_at', zone, 'updated_at', 'updated_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'complainant_reply', 'created_at', 'created_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'complaint', 'closed_at', 'closed_at', zone, 'created_at', 'created_at', zone, 'decided_at', 'decided_at', zone, 'due_at', 'due_at', zone, 'escalated_at', 'escalated_at', zone, 'received_at', 'received_at', zone, 'resolved_at', 'resolved_at', zone, 'sla_paused_at', 'sla_paused_at', zone, 'sla_warned_at', 'sla_warned_at', zone, 'status_changed_at', 'status_changed_at', zone, 'tracking_locked_until', 'tracking_locked_until', zone, 'updated_at', 'updated_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'complaint_attachment', 'created_at', 'created_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'complaint_note', 'created_at', 'created_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'notification', 'created_at', 'created_at', zone, 'read_at', 'read_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'public_holiday', 'created_at', 'created_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'service_level', 'updated_at', 'updated_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'staff_session', 'created_at', 'created_at', zone, 'expires_at', 'expires_at', zone, 'last_seen_at', 'last_seen_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'staff_user', 'created_at', 'created_at', zone, 'last_login_at', 'last_login_at', zone, 'locked_until', 'locked_until', zone, 'password_changed_at', 'password_changed_at', zone, 'reset_requested_at', 'reset_requested_at', zone, 'updated_at', 'updated_at', zone);
  EXECUTE format('UPDATE %I SET %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC'', %I = (%I AT TIME ZONE %L) AT TIME ZONE ''UTC''', 'work_unit', 'created_at', 'created_at', zone, 'updated_at', 'updated_at', zone);
END
$$;
