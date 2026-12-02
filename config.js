/* Settings for your own copy of the site.
   Leave both Supabase values empty and the page still works: shelves are then kept in each visitor's own browser.
   Fill them in (Supabase dashboard, Project Settings, API) and saved shelves are shared with every visitor.
   The publishable key is meant to be public. Never put the service_role key or the database password here. */
window.SHELF_CONFIG = {
  supabaseUrl: "https://omzdejterygghiarslwo.supabase.co",
  supabaseKey: "sb_publishable_IGZKl0lYIfoL8t9H1o3ZmA_kjVGWzWQ",
  /* the host's own line on each of their books, by book id: { frankl: "The one I give to friends." } */
  hostNotes: {}
};
