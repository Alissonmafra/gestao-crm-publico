import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface TokenData {
  access_token: string;
  refresh_token: string | null;
  token_expires_at: string;
}

interface AppointmentRecord {
  id: string;
  account_id: string;
  title: string;
  start_time: string;
  attendee_email: string | null;
  attendee_name: string | null;
  attendee_phone: string | null;
  location: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function createNotificationsForAppointment(
  supabase: any,
  appointment: AppointmentRecord
): Promise<void> {
  const start = new Date(appointment.start_time);
  const now = new Date();

  // Calculate reminder times
  const minus24h = new Date(start.getTime() - 24 * 60 * 60 * 1000);
  const minus2h = new Date(start.getTime() - 2 * 60 * 60 * 1000);

  const rows: Record<string, unknown>[] = [];

  // Confirmation - send immediately via available channels
  if (appointment.attendee_email) {
    rows.push({
      account_id: appointment.account_id,
      appointment_id: appointment.id,
      channel: "email",
      type: "confirmation",
      send_at: now.toISOString(),
      payload: {},
    });
  }

  if (appointment.attendee_phone) {
    rows.push({
      account_id: appointment.account_id,
      appointment_id: appointment.id,
      channel: "whatsapp",
      type: "confirmation",
      send_at: now.toISOString(),
      payload: {},
    });
  }

  // 24h reminder - only if in the future
  if (minus24h > now) {
    if (appointment.attendee_email) {
      rows.push({
        account_id: appointment.account_id,
        appointment_id: appointment.id,
        channel: "email",
        type: "reminder_24h",
        send_at: minus24h.toISOString(),
        payload: {},
      });
    }
    if (appointment.attendee_phone) {
      rows.push({
        account_id: appointment.account_id,
        appointment_id: appointment.id,
        channel: "whatsapp",
        type: "reminder_24h",
        send_at: minus24h.toISOString(),
        payload: {},
      });
    }
  }

  // 2h reminder - only if in the future
  if (minus2h > now) {
    if (appointment.attendee_email) {
      rows.push({
        account_id: appointment.account_id,
        appointment_id: appointment.id,
        channel: "email",
        type: "reminder_2h",
        send_at: minus2h.toISOString(),
        payload: {},
      });
    }
    if (appointment.attendee_phone) {
      rows.push({
        account_id: appointment.account_id,
        appointment_id: appointment.id,
        channel: "whatsapp",
        type: "reminder_2h",
        send_at: minus2h.toISOString(),
        payload: {},
      });
    }
  }

  if (rows.length === 0) {
    console.log("No notifications to schedule (no contact info or past event)");
    return;
  }

  const { error } = await supabase
    .from("appointment_notifications")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .insert(rows as any);

  if (error) {
    console.error("Error inserting appointment_notifications:", error);
  } else {
    console.log(`📅 Scheduled ${rows.length} notifications for appointment ${appointment.id}`);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function cancelPendingNotifications(
  supabase: any,
  appointmentId: string
): Promise<void> {
  // Use raw query approach to avoid type issues with new table
  const { error } = await (supabase as any)
    .from("appointment_notifications")
    .update({ status: "canceled" })
    .eq("appointment_id", appointmentId)
    .eq("status", "pending");

  if (error) {
    console.error("Error canceling notifications:", error);
  } else {
    console.log(`🚫 Canceled pending notifications for appointment ${appointmentId}`);
  }
}

async function refreshAccessToken(connection: TokenData, accountId: string, supabase: any): Promise<string> {
  const expiresAt = new Date(connection.token_expires_at);
  const now = new Date();
  
  // If token is not expired (with 5 min buffer), return it
  if (expiresAt > new Date(now.getTime() + 5 * 60 * 1000)) {
    return connection.access_token;
  }

  console.log("Token expired, refreshing...");

  if (!connection.refresh_token) {
    throw new Error("No refresh token available");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      refresh_token: connection.refresh_token,
      grant_type: "refresh_token",
    }),
  });

  const data = await response.json();
  
  if (data.error) {
    console.error("Token refresh error:", data);
    throw new Error(`Token refresh failed: ${data.error}`);
  }

  const newExpiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();

  // Update token in database
  await supabase
    .from("google_calendar_connections")
    .update({
      access_token: data.access_token,
      token_expires_at: newExpiresAt,
      ...(data.refresh_token && { refresh_token: data.refresh_token }),
    })
    .eq("account_id", accountId);

  console.log("Token refreshed successfully");
  return data.access_token;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(
      JSON.stringify({ error: "Unauthorized" }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    
    const url = new URL(req.url);
    const action = url.searchParams.get("action");
    const body = req.method === "POST" || req.method === "PUT" || req.method === "DELETE" 
      ? await req.json() 
      : null;

    const accountId = body?.account_id || url.searchParams.get("account_id");

    if (!accountId) {
      return new Response(
        JSON.stringify({ error: "account_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get connection
    const { data: connection, error: connError } = await supabase
      .from("google_calendar_connections")
      .select("*")
      .eq("account_id", accountId)
      .eq("is_active", true)
      .maybeSingle();

    if (connError || !connection) {
      return new Response(
        JSON.stringify({ error: "Google Calendar not connected" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const accessToken = await refreshAccessToken(connection, accountId, supabase);
    const calendarId = connection.calendar_id || "primary";

    // Action: List available calendars
    if (action === "list-calendars") {
      console.log("Fetching available calendars...");
      
      const response = await fetch(
        "https://www.googleapis.com/calendar/v3/users/me/calendarList",
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      const data = await response.json();
      
      if (data.error) {
        console.error("List calendars error:", data.error);
        return new Response(
          JSON.stringify({ error: data.error.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const calendars = (data.items || []).map((cal: any) => ({
        id: cal.id,
        summary: cal.summary || cal.id,
        primary: cal.primary || false,
        accessRole: cal.accessRole,
        backgroundColor: cal.backgroundColor,
      }));

      console.log(`Found ${calendars.length} calendars:`, calendars.map((c: any) => c.summary));

      return new Response(
        JSON.stringify({ calendars }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: Select calendar
    if (action === "select-calendar") {
      const { calendar_id: selectedCalendarId } = body;

      if (!selectedCalendarId) {
        return new Response(
          JSON.stringify({ error: "calendar_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error: updateError } = await supabase
        .from("google_calendar_connections")
        .update({ calendar_id: selectedCalendarId, updated_at: new Date().toISOString() })
        .eq("account_id", accountId);

      if (updateError) {
        console.error("Update calendar error:", updateError);
        return new Response(
          JSON.stringify({ error: updateError.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      console.log(`Calendar updated to: ${selectedCalendarId}`);

      return new Response(
        JSON.stringify({ success: true, calendar_id: selectedCalendarId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: List events
    if (action === "list-events") {
      const timeMin = url.searchParams.get("time_min") || new Date().toISOString();
      const timeMax = url.searchParams.get("time_max");
      const maxResults = url.searchParams.get("max_results") || "50";

      let apiUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?` +
        `timeMin=${encodeURIComponent(timeMin)}` +
        `&maxResults=${maxResults}` +
        `&singleEvents=true` +
        `&orderBy=startTime`;
      
      if (timeMax) {
        apiUrl += `&timeMax=${encodeURIComponent(timeMax)}`;
      }

      const response = await fetch(apiUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const data = await response.json();
      
      if (data.error) {
        console.error("Google Calendar API error:", data.error);
        return new Response(
          JSON.stringify({ error: data.error.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      console.log(`Listed ${data.items?.length || 0} events`);

      return new Response(
        JSON.stringify({ events: data.items || [] }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: Create event
    if (action === "create-event") {
      const { title, description, start_time, end_time, location, attendee_email, attendee_name, attendee_phone, lead_id } = body;

      if (!title || !start_time || !end_time) {
        return new Response(
          JSON.stringify({ error: "title, start_time, and end_time are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const event: any = {
        summary: title,
        description: description || "",
        start: {
          dateTime: start_time,
          timeZone: "America/Sao_Paulo",
        },
        end: {
          dateTime: end_time,
          timeZone: "America/Sao_Paulo",
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: "email", minutes: 24 * 60 },
            { method: "popup", minutes: 30 },
          ],
        },
      };

      if (location) event.location = location;
      if (attendee_email) {
        event.attendees = [{ email: attendee_email, displayName: attendee_name || attendee_email }];
      }

      const response = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?sendUpdates=all`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(event),
        }
      );

      const createdEvent = await response.json();

      if (createdEvent.error) {
        console.error("Create event error:", createdEvent.error);
        return new Response(
          JSON.stringify({ error: createdEvent.error.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      console.log("Created event:", createdEvent.id);

      // Save to appointments table - now including attendee_phone
      const { data: appointment, error: appointmentError } = await supabase
        .from("appointments")
        .insert({
          account_id: accountId,
          lead_id: lead_id || null,
          google_event_id: createdEvent.id,
          title,
          description,
          start_time,
          end_time,
          location,
          attendee_email,
          attendee_name,
          attendee_phone: attendee_phone || null,
          status: "scheduled",
        })
        .select()
        .single();

      if (appointmentError) {
        console.error("Appointment insert error:", appointmentError);
      }

      // Schedule notifications for the new appointment
      if (!appointmentError && appointment) {
        await createNotificationsForAppointment(supabase, {
          id: appointment.id,
          account_id: accountId,
          title,
          start_time,
          attendee_email: attendee_email || null,
          attendee_name: attendee_name || null,
          attendee_phone: attendee_phone || null,
          location: location || null,
        });
      }

      return new Response(
        JSON.stringify({ event: createdEvent, appointment }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: Update event
    if (action === "update-event") {
      const { 
        event_id, 
        appointment_id, 
        title, 
        description, 
        start_time, 
        end_time, 
        location, 
        status,
        attendee_phone,
        attendee_name,
        attendee_email,
        lead_id
      } = body;

      if (!event_id && !appointment_id) {
        return new Response(
          JSON.stringify({ error: "event_id or appointment_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      let googleEventId = event_id;
      
      // If appointment_id provided, get the google_event_id
      if (!googleEventId && appointment_id) {
        const { data: apt } = await supabase
          .from("appointments")
          .select("google_event_id")
          .eq("id", appointment_id)
          .single();
        googleEventId = apt?.google_event_id;
      }

      if (googleEventId) {
        const eventUpdate: any = {};
        if (title) eventUpdate.summary = title;
        if (description !== undefined) eventUpdate.description = description;
        if (start_time) eventUpdate.start = { dateTime: start_time, timeZone: "America/Sao_Paulo" };
        if (end_time) eventUpdate.end = { dateTime: end_time, timeZone: "America/Sao_Paulo" };
        if (location !== undefined) eventUpdate.location = location;

        const response = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${googleEventId}`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(eventUpdate),
          }
        );

        const updatedEvent = await response.json();

        if (updatedEvent.error) {
          console.error("Update event error:", updatedEvent.error);
        }
      }

      // Update appointment in database
      if (appointment_id) {
        const updateData: any = { updated_at: new Date().toISOString() };
        if (title) updateData.title = title;
        if (description !== undefined) updateData.description = description;
        if (start_time) updateData.start_time = start_time;
        if (end_time) updateData.end_time = end_time;
        if (location !== undefined) updateData.location = location;
        if (status) updateData.status = status;
        // Also update attendee info for WhatsApp reminders
        if (attendee_phone !== undefined) updateData.attendee_phone = attendee_phone;
        if (attendee_name !== undefined) updateData.attendee_name = attendee_name;
        if (attendee_email !== undefined) updateData.attendee_email = attendee_email;
        if (lead_id !== undefined) updateData.lead_id = lead_id;

        const { data: updatedAppointment, error: dbUpdateError } = await supabase
          .from("appointments")
          .update(updateData)
          .eq("id", appointment_id)
          .select()
          .single();

        if (dbUpdateError) {
          console.error("DB update appointment error:", dbUpdateError);
        } else if (updatedAppointment) {
          // Cancel old pending notifications and reschedule
          await cancelPendingNotifications(supabase, appointment_id);
          await createNotificationsForAppointment(supabase, {
            id: updatedAppointment.id,
            account_id: accountId,
            title: updatedAppointment.title,
            start_time: updatedAppointment.start_time,
            attendee_email: updatedAppointment.attendee_email,
            attendee_name: updatedAppointment.attendee_name,
            attendee_phone: updatedAppointment.attendee_phone,
            location: updatedAppointment.location,
          });
        }
      }

      console.log("Updated event:", googleEventId || appointment_id);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: Delete event
    if (action === "delete-event") {
      const { event_id, appointment_id } = body;

      if (!event_id && !appointment_id) {
        return new Response(
          JSON.stringify({ error: "event_id or appointment_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      let googleEventId = event_id;

      if (!googleEventId && appointment_id) {
        const { data: apt } = await supabase
          .from("appointments")
          .select("google_event_id")
          .eq("id", appointment_id)
          .single();
        googleEventId = apt?.google_event_id;
      }

      if (googleEventId) {
        const response = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${googleEventId}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );

        if (!response.ok && response.status !== 404) {
          const error = await response.text();
          console.error("Delete event error:", error);
        }
      }

      // Cancel pending notifications before deleting
      if (appointment_id) {
        await cancelPendingNotifications(supabase, appointment_id);
      }

      // Delete from database
      if (appointment_id) {
        await supabase
          .from("appointments")
          .delete()
          .eq("id", appointment_id);
      } else if (googleEventId) {
        await supabase
          .from("appointments")
          .delete()
          .eq("google_event_id", googleEventId)
          .eq("account_id", accountId);
      }

      console.log("Deleted event:", googleEventId || appointment_id);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: Sync events (fetch from Google and update local DB)
    if (action === "sync") {
      // Include past 30 days and future 90 days
      const timeMin = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const timeMax = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

      console.log(`=== SYNC START ===`);
      console.log(`Calendar ID: ${calendarId}`);
      console.log(`Time range: ${timeMin} to ${timeMax}`);
      console.log(`Account ID: ${accountId}`);

      const apiUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?` +
        `timeMin=${encodeURIComponent(timeMin)}` +
        `&timeMax=${encodeURIComponent(timeMax)}` +
        `&maxResults=500` +
        `&singleEvents=true` +
        `&orderBy=startTime`;

      console.log(`API URL: ${apiUrl}`);

      const response = await fetch(apiUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      console.log(`Google API Response Status: ${response.status}`);

      const data = await response.json();

      if (data.error) {
        console.error("Sync error from Google API:", data.error);
        return new Response(
          JSON.stringify({ error: data.error.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const googleEvents = data.items || [];
      console.log(`Google returned ${googleEvents.length} events`);
      
      // Log first 5 events for debugging
      if (googleEvents.length > 0) {
        console.log("Sample events:", googleEvents.slice(0, 5).map((e: any) => ({
          id: e.id,
          summary: e.summary,
          start: e.start,
          end: e.end,
          status: e.status,
        })));
      } else {
        console.log("No events returned from Google Calendar");
        console.log("Full response data:", JSON.stringify(data, null, 2));
      }

      let synced = 0;
      let errors = 0;

      for (const event of googleEvents) {
        // Handle both dateTime (specific time) and date (all-day events)
        let startTime = event.start?.dateTime || event.start?.date;
        let endTime = event.end?.dateTime || event.end?.date;

        // For all-day events, add time component
        if (event.start?.date && !event.start?.dateTime) {
          startTime = `${event.start.date}T00:00:00`;
          endTime = `${event.end.date}T23:59:59`;
        }

        if (!startTime || !endTime) {
          console.log(`Skipping event ${event.id} - no start/end time`);
          continue;
        }

        // Skip cancelled events
        if (event.status === "cancelled") {
          console.log(`Skipping cancelled event: ${event.id}`);
          continue;
        }

        console.log(`Processing event: ${event.summary || event.id} (${startTime} - ${endTime})`);

        const { error: upsertError } = await supabase
          .from("appointments")
          .upsert({
            account_id: accountId,
            google_event_id: event.id,
            title: event.summary || "Sem título",
            description: event.description || null,
            start_time: startTime,
            end_time: endTime,
            location: event.location || null,
            attendee_email: event.attendees?.[0]?.email || null,
            attendee_name: event.attendees?.[0]?.displayName || null,
            status: "scheduled",
          }, { onConflict: "account_id,google_event_id" });

        if (upsertError) {
          console.error(`Error upserting event ${event.id}:`, upsertError);
          errors++;
        } else {
          synced++;
        }
      }

      console.log(`=== SYNC COMPLETE ===`);
      console.log(`Total events from Google: ${googleEvents.length}`);
      console.log(`Successfully synced: ${synced}`);
      console.log(`Errors: ${errors}`);

      return new Response(
        JSON.stringify({ 
          success: true, 
          synced,
          total: googleEvents.length,
          errors,
          calendar_id: calendarId
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error: unknown) {
    console.error("Error in google-calendar:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
