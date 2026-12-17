export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_restrictions: {
        Row: {
          changed_at: string
          changed_by: string
          reason: string
          status: string
          user_id: string
        }
        Insert: {
          changed_at?: string
          changed_by: string
          reason?: string
          status?: string
          user_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string
          reason?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_restrictions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_log: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          destinations: string[]
          id: string
          notification_body: string
          notification_title: string
          reason: string
          recipient_id: string
          result: string
          target_id: string
          target_label: string
          target_type: string
        }
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          destinations: string[]
          id: string
          notification_body: string
          notification_title: string
          reason: string
          recipient_id: string
          result?: string
          target_id: string
          target_label: string
          target_type: string
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          destinations?: string[]
          id?: string
          notification_body?: string
          notification_title?: string
          reason?: string
          recipient_id?: string
          result?: string
          target_id?: string
          target_label?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_log_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      community_notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          kind: string
          post_id: string | null
          read: boolean
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind: string
          post_id?: string | null
          read?: boolean
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          post_id?: string | null
          read?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_notifications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          author_id: string
          comments_count: number
          content: string
          created_at: string
          favorites_count: number
          id: string
          likes_count: number
          shares_count: number
          updated_at: string
        }
        Insert: {
          author_id: string
          comments_count?: number
          content?: string
          created_at?: string
          favorites_count?: number
          id?: string
          likes_count?: number
          shares_count?: number
          updated_at?: string
        }
        Update: {
          author_id?: string
          comments_count?: number
          content?: string
          created_at?: string
          favorites_count?: number
          id?: string
          likes_count?: number
          shares_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          created_at: string
          details: string
          id: string
          reason: string
          reporter_id: string
          resolution_reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          target_id: string
          target_label: string
          target_owner_id: string
          target_type: string
        }
        Insert: {
          created_at?: string
          details?: string
          id?: string
          reason: string
          reporter_id: string
          resolution_reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id: string
          target_label: string
          target_owner_id: string
          target_type: string
        }
        Update: {
          created_at?: string
          details?: string
          id?: string
          reason?: string
          reporter_id?: string
          resolution_reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id?: string
          target_label?: string
          target_owner_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_target_owner_id_fkey"
            columns: ["target_owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          admin_action_id: string | null
          body: string | null
          created_at: string
          id: string
          kind: string | null
          post_id: string | null
          read: boolean
          title: string
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          admin_action_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          kind?: string | null
          post_id?: string | null
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          admin_action_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          kind?: string | null
          post_id?: string | null
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_admin_action_id_fkey"
            columns: ["admin_action_id"]
            isOneToOne: false
            referencedRelation: "admin_audit_log"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_visits: {
        Row: {
          first_seen: string
          visit_day: string
          visitor_id: string
        }
        Insert: {
          first_seen?: string
          visit_day?: string
          visitor_id: string
        }
        Update: {
          first_seen?: string
          visit_day?: string
          visitor_id?: string
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          author_id: string
          content: string
          created_at: string
          id: string
          post_id: string
        }
        Insert: {
          author_id: string
          content: string
          created_at?: string
          id?: string
          post_id: string
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_favorites: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_favorites_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_images: {
        Row: {
          created_at: string
          height: number | null
          id: string
          owner_id: string
          position: number
          post_id: string
          storage_path: string
          width: number | null
        }
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          owner_id: string
          position?: number
          post_id: string
          storage_path: string
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          owner_id?: string
          position?: number
          post_id?: string
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "post_images_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_images_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_shares: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_shares_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_details: {
        Row: {
          behance: string | null
          behance_vis: string
          contact_email: string | null
          contact_email_vis: string
          facebook: string | null
          facebook_vis: string
          instagram: string | null
          instagram_vis: string
          phone: string | null
          phone_vis: string
          updated_at: string
          user_id: string
          website: string | null
          website_vis: string
        }
        Insert: {
          behance?: string | null
          behance_vis?: string
          contact_email?: string | null
          contact_email_vis?: string
          facebook?: string | null
          facebook_vis?: string
          instagram?: string | null
          instagram_vis?: string
          phone?: string | null
          phone_vis?: string
          updated_at?: string
          user_id: string
          website?: string | null
          website_vis?: string
        }
        Update: {
          behance?: string | null
          behance_vis?: string
          contact_email?: string | null
          contact_email_vis?: string
          facebook?: string | null
          facebook_vis?: string
          instagram?: string | null
          instagram_vis?: string
          phone?: string | null
          phone_vis?: string
          updated_at?: string
          user_id?: string
          website?: string | null
          website_vis?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_details_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_notifications: {
        Row: {
          action_id: string
          body: string
          created_at: string
          id: string
          read: boolean
          title: string
          user_id: string
        }
        Insert: {
          action_id: string
          body: string
          created_at?: string
          id?: string
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          action_id?: string
          body?: string
          created_at?: string
          id?: string
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_notifications_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "admin_audit_log"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string
          birth_date: string | null
          completed_at: string | null
          country_code: string | null
          cover_url: string | null
          created_at: string
          display_name: string
          first_name: string
          followers_count: number
          following_count: number
          id: string
          last_name: string
          name_changed_at: string | null
          onboarding_step: number
          posts_count: number
          profession: string | null
          profile_completed: boolean
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string
          birth_date?: string | null
          completed_at?: string | null
          country_code?: string | null
          cover_url?: string | null
          created_at?: string
          display_name?: string
          first_name?: string
          followers_count?: number
          following_count?: number
          id: string
          last_name?: string
          name_changed_at?: string | null
          onboarding_step?: number
          posts_count?: number
          profession?: string | null
          profile_completed?: boolean
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string
          birth_date?: string | null
          completed_at?: string | null
          country_code?: string | null
          cover_url?: string | null
          created_at?: string
          display_name?: string
          first_name?: string
          followers_count?: number
          following_count?: number
          id?: string
          last_name?: string
          name_changed_at?: string | null
          onboarding_step?: number
          posts_count?: number
          profession?: string | null
          profile_completed?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      resource_downloads: {
        Row: {
          created_at: string
          id: string
          resource_id: string
          visitor_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          resource_id: string
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          resource_id?: string
          visitor_id?: string
        }
        Relationships: []
      }
      resource_files: {
        Row: {
          id: string
          mime: string
          name: string
          resource_id: string
          size_bytes: number
          storage_path: string
        }
        Insert: {
          id?: string
          mime?: string
          name: string
          resource_id: string
          size_bytes: number
          storage_path: string
        }
        Update: {
          id?: string
          mime?: string
          name?: string
          resource_id?: string
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "resource_files_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "resources"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_likes: {
        Row: {
          created_at: string
          id: string
          resource_id: string
          visitor_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          resource_id: string
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          resource_id?: string
          visitor_id?: string
        }
        Relationships: []
      }
      resource_saves: {
        Row: {
          created_at: string
          id: string
          resource_id: string
          visitor_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          resource_id: string
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          resource_id?: string
          visitor_id?: string
        }
        Relationships: []
      }
      resources: {
        Row: {
          category: string
          created_at: string
          description_ar: string
          description_en: string
          id: string
          owner_id: string
          preview_path: string | null
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string
          type: string
        }
        Insert: {
          category: string
          created_at?: string
          description_ar?: string
          description_en?: string
          id?: string
          owner_id: string
          preview_path?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title: string
          type: string
        }
        Update: {
          category?: string
          created_at?: string
          description_ar?: string
          description_en?: string
          id?: string
          owner_id?: string
          preview_path?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "resources_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vector_chats: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vector_messages: {
        Row: {
          chat_id: string
          content: string
          created_at: string
          id: string
          image_mime: string | null
          image_path: string | null
          response_parts: Json | null
          role: string
          user_id: string
        }
        Insert: {
          chat_id: string
          content?: string
          created_at?: string
          id?: string
          image_mime?: string | null
          image_path?: string | null
          response_parts?: Json | null
          role: string
          user_id: string
        }
        Update: {
          chat_id?: string
          content?: string
          created_at?: string
          id?: string
          image_mime?: string | null
          image_path?: string | null
          response_parts?: Json | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vector_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "vector_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      vector_message_reactions: {
        Row: {
          by_role: string
          chat_id: string
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        Insert: {
          by_role: string
          chat_id: string
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          by_role?: string
          chat_id?: string
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vector_message_reactions_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "vector_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vector_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "vector_messages"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_is_active: { Args: { _user: string }; Returns: boolean }
      admin_action_preview: {
        Args: { _action: string; _id: string; _type: string }
        Returns: Json
      }
      admin_dashboard: {
        Args: {
          _offset?: number
          _period?: string
          _search?: string
          _section?: string
          _sort?: string
          _status?: string
          _type?: string
        }
        Returns: Json
      }
      admin_execute_action: {
        Args: {
          _action: string
          _body: string
          _destinations: string[]
          _id: string
          _reason: string
          _recipient: string
          _request: string
          _title: string
          _type: string
        }
        Returns: Json
      }
      community_feed: {
        Args: {
          _author?: string
          _limit?: number
          _offset?: number
          _search?: string
          _sort?: string
        }
        Returns: {
          author_avatar: string
          author_id: string
          author_name: string
          comments_count: number
          content: string
          created_at: string
          favorited: boolean
          favorites_count: number
          id: string
          images: Json
          liked: boolean
          likes_count: number
          shares_count: number
        }[]
      }
      community_notify: {
        Args: { _actor: string; _kind: string; _post: string; _user: string }
        Returns: undefined
      }
      complete_profile: { Args: never; Returns: undefined }
      get_profile_details: {
        Args: { _user: string }
        Returns: {
          behance: string
          contact_email: string
          facebook: string
          instagram: string
          phone: string
          website: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_profile_complete: { Args: { _uid: string }; Returns: boolean }
      is_vector_admin: { Args: never; Returns: boolean }
      resource_interaction_counts: {
        Args: never
        Returns: {
          downloads: number
          likes: number
          resource_id: string
          saves: number
        }[]
      }
      submit_content_report: {
        Args: { _details?: string; _id: string; _reason: string; _type: string }
        Returns: string
      }
      submit_resource_report: {
        Args: { _details?: string; _id: string; _reason: string }
        Returns: string
      }
      submit_resource: {
        Args: {
          _category: string
          _description_ar: string
          _description_en: string
          _files: Json
          _id: string
          _preview: string
          _title: string
          _type: string
        }
        Returns: string
      }
      track_platform_visit: { Args: { _visitor: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
