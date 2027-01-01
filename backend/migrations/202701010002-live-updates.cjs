module.exports = {
  async up(q) {
    await q.sequelize.query(`
      CREATE FUNCTION busgo_changed() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_TABLE_NAME = 'trip_seats' THEN
          PERFORM pg_notify('busgo_changes', 'seats:' || NEW.trip_id);
        ELSE
          PERFORM pg_notify('busgo_changes', 'notifications:' || NEW.user_id);
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER busgo_seat_status AFTER UPDATE OF status ON trip_seats
        FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION busgo_changed();
      CREATE TRIGGER busgo_notification AFTER INSERT ON notifications
        FOR EACH ROW EXECUTE FUNCTION busgo_changed();
      CREATE INDEX pass_usage_lookup ON pass_usage (bus_pass_id, trip_id);
    `);
  },
  async down(q) {
    await q.sequelize.query(`
      DROP TRIGGER busgo_seat_status ON trip_seats;
      DROP TRIGGER busgo_notification ON notifications;
      DROP FUNCTION busgo_changed();
      DROP INDEX pass_usage_lookup;
    `);
  }
};
