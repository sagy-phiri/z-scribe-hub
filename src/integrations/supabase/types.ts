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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      admin_activity_log: {
        Row: {
          action_type: string
          created_at: string
          description: string | null
          id: string
          metadata: Json | null
          target_id: string | null
          target_table: string | null
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          target_id?: string | null
          target_table?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          action_type?: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          target_id?: string | null
          target_table?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      ai_cache: {
        Row: {
          cache_key: string
          created_at: string
          id: string
          input_hash: string
          prompt_type: string
          response: NonNullable<Json>
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          id?: string
          input_hash: string
          prompt_type: string
          response: NonNullable<Json>
          user_id?: string | null
        }
        Update: {
          cache_key?: string
          created_at?: string
          id?: string
          input_hash?: string
          prompt_type?: string
          response?: NonNullable<Json>
          user_id?: string | null
        }
        Relationships: []
      }
      ai_cache_v2: {
        Row: {
          cache_key: string
          created_at: string
          id: string
          input_hash: string
          model: string | null
          provider: string | null
          response: NonNullable<Json>
          subject: string | null
          subtopic: string | null
          task_type: string
          topic: string | null
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          id?: string
          input_hash: string
          model?: string | null
          provider?: string | null
          response: NonNullable<Json>
          subject?: string | null
          subtopic?: string | null
          task_type: string
          topic?: string | null
        }
        Update: {
          cache_key?: string
          created_at?: string
          id?: string
          input_hash?: string
          model?: string | null
          provider?: string | null
          response?: NonNullable<Json>
          subject?: string | null
          subtopic?: string | null
          task_type?: string
          topic?: string | null
        }
        Relationships: []
      }
      ai_model_health_logs: {
        Row: {
          capability: string
          checked_at: string
          error: string | null
          function_name: string
          http_status: number | null
          id: string
          latency_ms: number
          model: string
          provider: string
          secret_name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          capability: string
          checked_at?: string
          error?: string | null
          function_name: string
          http_status?: number | null
          id?: string
          latency_ms?: number
          model: string
          provider: string
          secret_name: string
          status: string
        }
        Update: {
          capability?: string
          checked_at?: string
          error?: string | null
          function_name?: string
          http_status?: number | null
          id?: string
          latency_ms?: number
          model?: string
          provider?: string
          secret_name?: string
          status?: string
        }
        Relationships: []
      }
      ai_provider_status: {
        Row: {
          balance_issue: boolean
          consecutive_failures: number
          cooldown_until: string | null
          enabled: boolean
          failure_count: number
          id: string
          last_error: string | null
          last_failure_at: string | null
          last_success_at: string | null
          provider: string
          rate_limited: boolean
          success_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance_issue?: boolean
          consecutive_failures?: number
          cooldown_until?: string | null
          enabled?: boolean
          failure_count?: number
          id?: string
          last_error?: string | null
          last_failure_at?: string | null
          last_success_at?: string | null
          provider: string
          rate_limited?: boolean
          success_count?: number
          updated_at?: string
        }
        Update: {
          balance_issue?: boolean
          consecutive_failures?: number
          cooldown_until?: string | null
          enabled?: boolean
          failure_count?: number
          id?: string
          last_error?: string | null
          last_failure_at?: string | null
          last_success_at?: string | null
          provider?: string
          rate_limited?: boolean
          success_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_settings: {
        Row: {
          admin_daily_text_limit: number
          ai_enabled: boolean
          ai_mode: string
          auto_diagram_generation_enabled: boolean
          auto_question_generation_enabled: boolean
          auto_summary_generation_enabled: boolean
          auto_video_generation_enabled: boolean
          autonomous_generation_enabled: boolean
          created_at: string
          daily_global_ai_budget: number
          daily_global_ai_calls_limit: number
          default_provider_priority: NonNullable<Json>
          free_daily_image_limit: number
          free_daily_text_limit: number
          id: number
          lovable_ai_fallback_enabled: boolean
          ollama_base_url: string | null
          ollama_mode: string | null
          ollama_model: string | null
          ollama_temperature: number | null
          question_generation_enabled: boolean
          scanner_enabled: boolean
          summary_generation_enabled: boolean
          teacher_daily_text_limit: number
          updated_at: string
          vision_ai_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          admin_daily_text_limit?: number
          ai_enabled?: boolean
          ai_mode?: string
          auto_diagram_generation_enabled?: boolean
          auto_question_generation_enabled?: boolean
          auto_summary_generation_enabled?: boolean
          auto_video_generation_enabled?: boolean
          autonomous_generation_enabled?: boolean
          created_at?: string
          daily_global_ai_budget?: number
          daily_global_ai_calls_limit?: number
          default_provider_priority?: NonNullable<Json>
          free_daily_image_limit?: number
          free_daily_text_limit?: number
          id?: number
          lovable_ai_fallback_enabled?: boolean
          ollama_base_url?: string | null
          ollama_mode?: string | null
          ollama_model?: string | null
          ollama_temperature?: number | null
          question_generation_enabled?: boolean
          scanner_enabled?: boolean
          summary_generation_enabled?: boolean
          teacher_daily_text_limit?: number
          updated_at?: string
          vision_ai_enabled?: boolean
        }
        Update: {
          admin_daily_text_limit?: number
          ai_enabled?: boolean
          ai_mode?: string
          auto_diagram_generation_enabled?: boolean
          auto_question_generation_enabled?: boolean
          auto_summary_generation_enabled?: boolean
          auto_video_generation_enabled?: boolean
          autonomous_generation_enabled?: boolean
          created_at?: string
          daily_global_ai_budget?: number
          daily_global_ai_calls_limit?: number
          default_provider_priority?: NonNullable<Json>
          free_daily_image_limit?: number
          free_daily_text_limit?: number
          id?: number
          lovable_ai_fallback_enabled?: boolean
          ollama_base_url?: string | null
          ollama_mode?: string | null
          ollama_model?: string | null
          ollama_temperature?: number | null
          question_generation_enabled?: boolean
          scanner_enabled?: boolean
          summary_generation_enabled?: boolean
          teacher_daily_text_limit?: number
          updated_at?: string
          vision_ai_enabled?: boolean
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          created_at: string
          error_message: string | null
          estimated_cost: number
          estimated_tokens: number
          id: string
          model: string | null
          provider: string | null
          subject: string | null
          subtopic: string | null
          success: boolean | null
          task_type: string
          topic: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          estimated_cost?: number
          estimated_tokens?: number
          id?: string
          model?: string | null
          provider?: string | null
          subject?: string | null
          subtopic?: string | null
          success?: boolean | null
          task_type: string
          topic?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          estimated_cost?: number
          estimated_tokens?: number
          id?: string
          model?: string | null
          provider?: string | null
          subject?: string | null
          subtopic?: string | null
          success?: boolean | null
          task_type?: string
          topic?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      ai_usage_daily: {
        Row: {
          count: number
          id: string
          updated_at: string
          usage_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          id?: string
          updated_at?: string
          usage_date?: string
          user_id: string
        }
        Update: {
          count?: number
          id?: string
          updated_at?: string
          usage_date?: string
          user_id?: string
        }
        Relationships: []
      }
      answer_history: {
        Row: {
          answer_text: string
          created_at: string
          feedback: string | null
          id: string
          is_correct: boolean
          points_awarded: number
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_text: string
          created_at?: string
          feedback?: string | null
          id?: string
          is_correct?: boolean
          points_awarded?: number
          question_id: string
          user_id: string
        }
        Update: {
          answer_text?: string
          created_at?: string
          feedback?: string | null
          id?: string
          is_correct?: boolean
          points_awarded?: number
          question_id?: string
          user_id?: string
        }
        Relationships: []
      }
      assessment_attempts: {
        Row: {
          assessment_id: string
          awarded_total: number
          created_at: string
          id: string
          max_total: number
          part_scores: NonNullable<Json>
          percent: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          awarded_total: number
          created_at?: string
          id?: string
          max_total: number
          part_scores?: NonNullable<Json>
          percent: number
          user_id: string
        }
        Update: {
          assessment_id?: string
          awarded_total?: number
          created_at?: string
          id?: string
          max_total?: number
          part_scores?: NonNullable<Json>
          percent?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_attempts_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessment_objects"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_blueprints: {
        Row: {
          assessment_objectives: NonNullable<Json>
          command_words: NonNullable<Json>
          common_misconceptions: NonNullable<Json>
          content_point_id: string
          created_at: string
          dependency_chain: NonNullable<Json>
          difficulty: string
          id: string
          notes: string | null
          real_world_context: string | null
          required_visuals: NonNullable<Json>
          scenario_type: string | null
          skill_level: string
          status: string
          subject: string
          subtopic: string | null
          topic: string | null
          total_marks: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_objectives?: NonNullable<Json>
          command_words?: NonNullable<Json>
          common_misconceptions?: NonNullable<Json>
          content_point_id: string
          created_at?: string
          dependency_chain?: NonNullable<Json>
          difficulty?: string
          id?: string
          notes?: string | null
          real_world_context?: string | null
          required_visuals?: NonNullable<Json>
          scenario_type?: string | null
          skill_level?: string
          status?: string
          subject: string
          subtopic?: string | null
          topic?: string | null
          total_marks?: number
          updated_at?: string
        }
        Update: {
          assessment_objectives?: NonNullable<Json>
          command_words?: NonNullable<Json>
          common_misconceptions?: NonNullable<Json>
          content_point_id?: string
          created_at?: string
          dependency_chain?: NonNullable<Json>
          difficulty?: string
          id?: string
          notes?: string | null
          real_world_context?: string | null
          required_visuals?: NonNullable<Json>
          scenario_type?: string | null
          skill_level?: string
          status?: string
          subject?: string
          subtopic?: string | null
          topic?: string | null
          total_marks?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_blueprints_content_point_id_fkey"
            columns: ["content_point_id"]
            isOneToOne: false
            referencedRelation: "question_objective_coverage"
            referencedColumns: ["content_point_id"]
          },
          {
            foreignKeyName: "assessment_blueprints_content_point_id_fkey"
            columns: ["content_point_id"]
            isOneToOne: false
            referencedRelation: "syllabus_content_points"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_objects: {
        Row: {
          assessment_objectives: NonNullable<Json>
          attempts_count: number
          avg_score: number | null
          blueprint_id: string | null
          command_words_used: NonNullable<Json>
          common_misconceptions: NonNullable<Json>
          content_point_id: string
          created_at: string
          difficulty: string
          examiner_notes: string | null
          figure_image_url: string | null
          generated_by_model: string | null
          id: string
          last_revised_at: string | null
          metadata: NonNullable<Json>
          qa_score: number | null
          qa_summary: NonNullable<Json>
          required_visuals: NonNullable<Json>
          retire_reason: string | null
          retired_at: string | null
          revision_advice: string | null
          revision_count: number
          scenario: string
          scenario_data: NonNullable<Json>
          scenario_type: string | null
          status: string
          subject: string
          subtopic: string | null
          success_rate: number | null
          title: string | null
          topic: string | null
          total_marks: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_objectives?: NonNullable<Json>
          attempts_count?: number
          avg_score?: number | null
          blueprint_id?: string | null
          command_words_used?: NonNullable<Json>
          common_misconceptions?: NonNullable<Json>
          content_point_id: string
          created_at?: string
          difficulty?: string
          examiner_notes?: string | null
          figure_image_url?: string | null
          generated_by_model?: string | null
          id?: string
          last_revised_at?: string | null
          metadata?: NonNullable<Json>
          qa_score?: number | null
          qa_summary?: NonNullable<Json>
          required_visuals?: NonNullable<Json>
          retire_reason?: string | null
          retired_at?: string | null
          revision_advice?: string | null
          revision_count?: number
          scenario: string
          scenario_data?: NonNullable<Json>
          scenario_type?: string | null
          status?: string
          subject: string
          subtopic?: string | null
          success_rate?: number | null
          title?: string | null
          topic?: string | null
          total_marks?: number
          updated_at?: string
        }
        Update: {
          assessment_objectives?: NonNullable<Json>
          attempts_count?: number
          avg_score?: number | null
          blueprint_id?: string | null
          command_words_used?: NonNullable<Json>
          common_misconceptions?: NonNullable<Json>
          content_point_id?: string
          created_at?: string
          difficulty?: string
          examiner_notes?: string | null
          figure_image_url?: string | null
          generated_by_model?: string | null
          id?: string
          last_revised_at?: string | null
          metadata?: NonNullable<Json>
          qa_score?: number | null
          qa_summary?: NonNullable<Json>
          required_visuals?: NonNullable<Json>
          retire_reason?: string | null
          retired_at?: string | null
          revision_advice?: string | null
          revision_count?: number
          scenario?: string
          scenario_data?: NonNullable<Json>
          scenario_type?: string | null
          status?: string
          subject?: string
          subtopic?: string | null
          success_rate?: number | null
          title?: string | null
          topic?: string | null
          total_marks?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_objects_blueprint_id_fkey"
            columns: ["blueprint_id"]
            isOneToOne: false
            referencedRelation: "assessment_blueprints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_objects_content_point_id_fkey"
            columns: ["content_point_id"]
            isOneToOne: false
            referencedRelation: "question_objective_coverage"
            referencedColumns: ["content_point_id"]
          },
          {
            foreignKeyName: "assessment_objects_content_point_id_fkey"
            columns: ["content_point_id"]
            isOneToOne: false
            referencedRelation: "syllabus_content_points"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_qa_results: {
        Row: {
          assessment_id: string
          check_name: string
          created_at: string
          details: string | null
          id: string
          passed: boolean
          regenerated: boolean
          severity: string
          suggested_fix: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          check_name: string
          created_at?: string
          details?: string | null
          id?: string
          passed: boolean
          regenerated?: boolean
          severity?: string
          suggested_fix?: string | null
        }
        Update: {
          assessment_id?: string
          check_name?: string
          created_at?: string
          details?: string | null
          id?: string
          passed?: boolean
          regenerated?: boolean
          severity?: string
          suggested_fix?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assessment_qa_results_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessment_objects"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_questions: {
        Row: {
          accepted_keywords: NonNullable<Json>
          assessment_id: string
          assessment_objective: string | null
          command_word: string
          common_mistakes: NonNullable<Json>
          created_at: string
          depends_on: NonNullable<Json>
          id: string
          mark_scheme: NonNullable<Json>
          marks: number
          model_answer: string | null
          order_index: number
          part_label: string
          question_text: string
          skill_level: string | null
          visual_ref: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_keywords?: NonNullable<Json>
          assessment_id: string
          assessment_objective?: string | null
          command_word: string
          common_mistakes?: NonNullable<Json>
          created_at?: string
          depends_on?: NonNullable<Json>
          id?: string
          mark_scheme?: NonNullable<Json>
          marks?: number
          model_answer?: string | null
          order_index: number
          part_label: string
          question_text: string
          skill_level?: string | null
          visual_ref?: string | null
        }
        Update: {
          accepted_keywords?: NonNullable<Json>
          assessment_id?: string
          assessment_objective?: string | null
          command_word?: string
          common_mistakes?: NonNullable<Json>
          created_at?: string
          depends_on?: NonNullable<Json>
          id?: string
          mark_scheme?: NonNullable<Json>
          marks?: number
          model_answer?: string | null
          order_index?: number
          part_label?: string
          question_text?: string
          skill_level?: string | null
          visual_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assessment_questions_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessment_objects"
            referencedColumns: ["id"]
          },
        ]
      }
      autonomous_engine_state: {
        Row: {
          autonomous_subject_key: string | null
          concurrency: number
          continuous_generation: boolean
          current_job: Json | null
          current_job_id: string | null
          current_output: string | null
          current_prompt: string | null
          current_stage: string | null
          current_subject: string | null
          current_subtopic: string | null
          current_topic: string | null
          daily_job_budget: number
          generation_target_subject: string | null
          id: number
          jobs_processed_today: number
          last_completed_at: string | null
          last_tick_at: string | null
          max_attempts: number
          ollama_checked_at: string | null
          ollama_ok: boolean | null
          paused_reason: string | null
          quality_threshold: number
          rotation_index: number
          running: boolean
          stale_minutes: number
          started_at: string | null
          updated_at: string
          worker_message: string | null
          worker_status: string
        }
        ComputedFields: never
        Insert: {
          autonomous_subject_key?: string | null
          concurrency?: number
          continuous_generation?: boolean
          current_job?: Json | null
          current_job_id?: string | null
          current_output?: string | null
          current_prompt?: string | null
          current_stage?: string | null
          current_subject?: string | null
          current_subtopic?: string | null
          current_topic?: string | null
          daily_job_budget?: number
          generation_target_subject?: string | null
          id?: number
          jobs_processed_today?: number
          last_completed_at?: string | null
          last_tick_at?: string | null
          max_attempts?: number
          ollama_checked_at?: string | null
          ollama_ok?: boolean | null
          paused_reason?: string | null
          quality_threshold?: number
          rotation_index?: number
          running?: boolean
          stale_minutes?: number
          started_at?: string | null
          updated_at?: string
          worker_message?: string | null
          worker_status?: string
        }
        Update: {
          autonomous_subject_key?: string | null
          concurrency?: number
          continuous_generation?: boolean
          current_job?: Json | null
          current_job_id?: string | null
          current_output?: string | null
          current_prompt?: string | null
          current_stage?: string | null
          current_subject?: string | null
          current_subtopic?: string | null
          current_topic?: string | null
          daily_job_budget?: number
          generation_target_subject?: string | null
          id?: number
          jobs_processed_today?: number
          last_completed_at?: string | null
          last_tick_at?: string | null
          max_attempts?: number
          ollama_checked_at?: string | null
          ollama_ok?: boolean | null
          paused_reason?: string | null
          quality_threshold?: number
          rotation_index?: number
          running?: boolean
          stale_minutes?: number
          started_at?: string | null
          updated_at?: string
          worker_message?: string | null
          worker_status?: string
        }
        Relationships: []
      }
      batch_generation_items: {
        Row: {
          attempts: number
          created_at: string
          error_message: string | null
          id: string
          item_type: string
          job_id: string
          output: string | null
          prompt: string | null
          started_at: string | null
          status: string
          subject: string
          subtopic: string
          summary_id: string | null
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          id?: string
          item_type: string
          job_id: string
          output?: string | null
          prompt?: string | null
          started_at?: string | null
          status?: string
          subject: string
          subtopic: string
          summary_id?: string | null
          topic: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          id?: string
          item_type?: string
          job_id?: string
          output?: string | null
          prompt?: string | null
          started_at?: string | null
          status?: string
          subject?: string
          subtopic?: string
          summary_id?: string | null
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "batch_generation_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "batch_generation_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      batch_generation_jobs: {
        Row: {
          created_at: string
          created_by: string | null
          failed_count: number
          generated_count: number
          id: string
          job_type: string
          options: NonNullable<Json>
          skipped_count: number
          status: string
          subject: string
          subtopics: NonNullable<Json>
          topics: NonNullable<Json>
          total_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          failed_count?: number
          generated_count?: number
          id?: string
          job_type: string
          options?: NonNullable<Json>
          skipped_count?: number
          status?: string
          subject: string
          subtopics?: NonNullable<Json>
          topics?: NonNullable<Json>
          total_count?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          failed_count?: number
          generated_count?: number
          id?: string
          job_type?: string
          options?: NonNullable<Json>
          skipped_count?: number
          status?: string
          subject?: string
          subtopics?: NonNullable<Json>
          topics?: NonNullable<Json>
          total_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      biology_question_templates: {
        Row: {
          assessment_objective: string
          command_word: string
          created_at: string
          id: string
          is_active: boolean
          marking_pattern: NonNullable<Json>
          max_marks: number
          min_marks: number
          parts_required: boolean
          question_pattern: string | null
          question_type: string
          sort_order: number
          stem_required: boolean
          template_description: string | null
          template_key: string
          title: string
          updated_at: string
          validation_rules: NonNullable<Json>
          visual_required: boolean
        }
        ComputedFields: never
        Insert: {
          assessment_objective: string
          command_word: string
          created_at?: string
          id?: string
          is_active?: boolean
          marking_pattern?: NonNullable<Json>
          max_marks?: number
          min_marks?: number
          parts_required?: boolean
          question_pattern?: string | null
          question_type: string
          sort_order?: number
          stem_required?: boolean
          template_description?: string | null
          template_key: string
          title: string
          updated_at?: string
          validation_rules?: NonNullable<Json>
          visual_required?: boolean
        }
        Update: {
          assessment_objective?: string
          command_word?: string
          created_at?: string
          id?: string
          is_active?: boolean
          marking_pattern?: NonNullable<Json>
          max_marks?: number
          min_marks?: number
          parts_required?: boolean
          question_pattern?: string | null
          question_type?: string
          sort_order?: number
          stem_required?: boolean
          template_description?: string | null
          template_key?: string
          title?: string
          updated_at?: string
          validation_rules?: NonNullable<Json>
          visual_required?: boolean
        }
        Relationships: []
      }
      biology_syllabus_points: {
        Row: {
          command_words: NonNullable<Json>
          common_mistakes: NonNullable<Json>
          content_point: string
          created_at: string
          difficulty_level: string
          exam_notes: string | null
          id: string
          is_active: boolean
          keywords: NonNullable<Json>
          learning_objective: string
          question_angles: NonNullable<Json>
          required_visuals: NonNullable<Json>
          sort_order: number
          subtopic: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          command_words?: NonNullable<Json>
          common_mistakes?: NonNullable<Json>
          content_point: string
          created_at?: string
          difficulty_level?: string
          exam_notes?: string | null
          id?: string
          is_active?: boolean
          keywords?: NonNullable<Json>
          learning_objective: string
          question_angles?: NonNullable<Json>
          required_visuals?: NonNullable<Json>
          sort_order?: number
          subtopic: string
          topic: string
          updated_at?: string
        }
        Update: {
          command_words?: NonNullable<Json>
          common_mistakes?: NonNullable<Json>
          content_point?: string
          created_at?: string
          difficulty_level?: string
          exam_notes?: string | null
          id?: string
          is_active?: boolean
          keywords?: NonNullable<Json>
          learning_objective?: string
          question_angles?: NonNullable<Json>
          required_visuals?: NonNullable<Json>
          sort_order?: number
          subtopic?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      buddies: {
        Row: {
          created_at: string
          id: string
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          id?: string
          user_a?: string
          user_b?: string
        }
        Relationships: []
      }
      buddy_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          code: string
          created_at: string
          from_user: string
          id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          code: string
          created_at?: string
          from_user: string
          id?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          code?: string
          created_at?: string
          from_user?: string
          id?: string
        }
        Relationships: []
      }
      buddy_nudges: {
        Row: {
          created_at: string
          from_user: string
          id: string
          message: string
          read_at: string | null
          to_user: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_user: string
          id?: string
          message?: string
          read_at?: string | null
          to_user: string
        }
        Update: {
          created_at?: string
          from_user?: string
          id?: string
          message?: string
          read_at?: string | null
          to_user?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          attachments: NonNullable<Json>
          content: string
          created_at: string
          id: string
          role: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          content?: string
          created_at?: string
          id?: string
          role: string
          thread_id: string
          user_id: string
        }
        Update: {
          attachments?: NonNullable<Json>
          content?: string
          created_at?: string
          id?: string
          role?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          created_at: string
          id: string
          pinned: boolean
          subject: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          pinned?: boolean
          subject?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          pinned?: boolean
          subject?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      command_words: {
        Row: {
          created_at: string
          definition: string
          evidence_required: string
          examples: NonNullable<Json>
          id: string
          skill_level: string
          typical_marks: number
          updated_at: string
          word: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          definition: string
          evidence_required: string
          examples?: NonNullable<Json>
          id?: string
          skill_level?: string
          typical_marks?: number
          updated_at?: string
          word: string
        }
        Update: {
          created_at?: string
          definition?: string
          evidence_required?: string
          examples?: NonNullable<Json>
          id?: string
          skill_level?: string
          typical_marks?: number
          updated_at?: string
          word?: string
        }
        Relationships: []
      }
      daily_quotes: {
        Row: {
          author: string
          category: string | null
          created_at: string
          featured_on: string | null
          id: string
          quote: string
        }
        ComputedFields: never
        Insert: {
          author: string
          category?: string | null
          created_at?: string
          featured_on?: string | null
          id?: string
          quote: string
        }
        Update: {
          author?: string
          category?: string | null
          created_at?: string
          featured_on?: string | null
          id?: string
          quote?: string
        }
        Relationships: []
      }
      demo_mark_attempts: {
        Row: {
          created_at: string
          id: number
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          ip_hash: string
        }
        Update: {
          created_at?: string
          id?: number
          ip_hash?: string
        }
        Relationships: []
      }
      diagram_images: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          image_url: string
          labels: Json | null
          prompt: string
          prompt_hash: string
          provider: string | null
          subject: string | null
          subtopic: string | null
          svg_code: string | null
          title: string | null
          topic: string | null
          updated_at: string
          visual_type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url: string
          labels?: Json | null
          prompt: string
          prompt_hash: string
          provider?: string | null
          subject?: string | null
          subtopic?: string | null
          svg_code?: string | null
          title?: string | null
          topic?: string | null
          updated_at?: string
          visual_type?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string
          labels?: Json | null
          prompt?: string
          prompt_hash?: string
          provider?: string | null
          subject?: string | null
          subtopic?: string | null
          svg_code?: string | null
          title?: string | null
          topic?: string | null
          updated_at?: string
          visual_type?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      exam_attempts: {
        Row: {
          answers: NonNullable<Json>
          breakdown: Json | null
          created_at: string
          id: string
          paper_id: string
          paper_type: string
          percentage: number
          predicted_grade: string | null
          started_at: string
          status: string
          subject_key: string
          submitted_at: string | null
          time_taken_seconds: number
          total_marks: number
          total_score: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          breakdown?: Json | null
          created_at?: string
          id?: string
          paper_id: string
          paper_type: string
          percentage?: number
          predicted_grade?: string | null
          started_at?: string
          status?: string
          subject_key: string
          submitted_at?: string | null
          time_taken_seconds?: number
          total_marks?: number
          total_score?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          breakdown?: Json | null
          created_at?: string
          id?: string
          paper_id?: string
          paper_type?: string
          percentage?: number
          predicted_grade?: string | null
          started_at?: string
          status?: string
          subject_key?: string
          submitted_at?: string | null
          time_taken_seconds?: number
          total_marks?: number
          total_score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_attempts_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_papers: {
        Row: {
          created_at: string
          duration_minutes: number
          grade_boundaries: NonNullable<Json>
          id: string
          paper_type: string
          questions: NonNullable<Json>
          subject_key: string
          title: string
          total_marks: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes?: number
          grade_boundaries?: NonNullable<Json>
          id?: string
          paper_type: string
          questions: NonNullable<Json>
          subject_key: string
          title: string
          total_marks?: number
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          grade_boundaries?: NonNullable<Json>
          id?: string
          paper_type?: string
          questions?: NonNullable<Json>
          subject_key?: string
          title?: string
          total_marks?: number
        }
        Relationships: []
      }
      examiner_reports: {
        Row: {
          created_at: string
          download_url: string
          id: string
          subject_code: string
          subject_name: string
          title: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          download_url: string
          id?: string
          subject_code: string
          subject_name: string
          title: string
          year: number
        }
        Update: {
          created_at?: string
          download_url?: string
          id?: string
          subject_code?: string
          subject_name?: string
          title?: string
          year?: number
        }
        Relationships: []
      }
      pending_permissions: {
        Row: {
          claimed: boolean
          created_at: string
          email: string
          id: string
          invited_by: string | null
          permission_keys: NonNullable<Json>
          role_to_assign: string | null
        }
        ComputedFields: never
        Insert: {
          claimed?: boolean
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          permission_keys?: NonNullable<Json>
          role_to_assign?: string | null
        }
        Update: {
          claimed?: boolean
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          permission_keys?: NonNullable<Json>
          role_to_assign?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          handle: string | null
          id: string
          learning_style: string | null
          locked_theme: string | null
          pilot_mode: boolean
          school_name: string | null
          selected_subjects: string[] | null
          theme_locked: boolean
          updated_at: string
          vibe_interests: string[]
          why_category: string | null
          why_statement: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string
          handle?: string | null
          id: string
          learning_style?: string | null
          locked_theme?: string | null
          pilot_mode?: boolean
          school_name?: string | null
          selected_subjects?: string[] | null
          theme_locked?: boolean
          updated_at?: string
          vibe_interests?: string[]
          why_category?: string | null
          why_statement?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          handle?: string | null
          id?: string
          learning_style?: string | null
          locked_theme?: string | null
          pilot_mode?: boolean
          school_name?: string | null
          selected_subjects?: string[] | null
          theme_locked?: boolean
          updated_at?: string
          vibe_interests?: string[]
          why_category?: string | null
          why_statement?: string | null
        }
        Relationships: []
      }
      question_generation_jobs: {
        Row: {
          attempts: number
          claimed_at: string | null
          claimed_by: string | null
          completed_at: string | null
          content_point_id: string
          created_at: string
          difficulty_mix: Json | null
          id: string
          job_kind: string
          last_error: string | null
          last_run_at: string | null
          payload: NonNullable<Json>
          priority: number
          quality_score: number | null
          stage: string
          status: string
          subject: string
          subtopic: string | null
          target_count: number
          topic: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          claimed_by?: string | null
          completed_at?: string | null
          content_point_id: string
          created_at?: string
          difficulty_mix?: Json | null
          id?: string
          job_kind?: string
          last_error?: string | null
          last_run_at?: string | null
          payload?: NonNullable<Json>
          priority?: number
          quality_score?: number | null
          stage?: string
          status?: string
          subject: string
          subtopic?: string | null
          target_count?: number
          topic?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          claimed_by?: string | null
          completed_at?: string | null
          content_point_id?: string
          created_at?: string
          difficulty_mix?: Json | null
          id?: string
          job_kind?: string
          last_error?: string | null
          last_run_at?: string | null
          payload?: NonNullable<Json>
          priority?: number
          quality_score?: number | null
          stage?: string
          status?: string
          subject?: string
          subtopic?: string | null
          target_count?: number
          topic?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_generation_jobs_content_point_id_fkey"
            columns: ["content_point_id"]
            isOneToOne: false
            referencedRelation: "question_objective_coverage"
            referencedColumns: ["content_point_id"]
          },
          {
            foreignKeyName: "question_generation_jobs_content_point_id_fkey"
            columns: ["content_point_id"]
            isOneToOne: false
            referencedRelation: "syllabus_content_points"
            referencedColumns: ["id"]
          },
        ]
      }
      question_generation_rejections: {
        Row: {
          attempt: number | null
          created_at: string
          failure_stage: string | null
          id: string
          job_id: string | null
          model: string | null
          provider: string | null
          quality_score: number | null
          question_number: number | null
          raw_question: Json | null
          reason: string
          run_id: string | null
          subject: string | null
          syllabus_point_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempt?: number | null
          created_at?: string
          failure_stage?: string | null
          id?: string
          job_id?: string | null
          model?: string | null
          provider?: string | null
          quality_score?: number | null
          question_number?: number | null
          raw_question?: Json | null
          reason: string
          run_id?: string | null
          subject?: string | null
          syllabus_point_id?: string | null
        }
        Update: {
          attempt?: number | null
          created_at?: string
          failure_stage?: string | null
          id?: string
          job_id?: string | null
          model?: string | null
          provider?: string | null
          quality_score?: number | null
          question_number?: number | null
          raw_question?: Json | null
          reason?: string
          run_id?: string | null
          subject?: string | null
          syllabus_point_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "question_generation_rejections_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "question_generation_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      question_generation_runs: {
        Row: {
          attempt: number | null
          created_at: string
          created_by: string | null
          debug: NonNullable<Json>
          duration_ms: number | null
          error_message: string | null
          generated_count: number
          id: string
          job_id: string | null
          model: string | null
          provider: string | null
          quality_score: number | null
          rejected_count: number
          requested_count: number
          status: string
          subject: string
          subtopic: string
          syllabus_point_id: string | null
          topic: string
          validation_status: string | null
        }
        ComputedFields: never
        Insert: {
          attempt?: number | null
          created_at?: string
          created_by?: string | null
          debug?: NonNullable<Json>
          duration_ms?: number | null
          error_message?: string | null
          generated_count?: number
          id?: string
          job_id?: string | null
          model?: string | null
          provider?: string | null
          quality_score?: number | null
          rejected_count?: number
          requested_count: number
          status?: string
          subject?: string
          subtopic: string
          syllabus_point_id?: string | null
          topic: string
          validation_status?: string | null
        }
        Update: {
          attempt?: number | null
          created_at?: string
          created_by?: string | null
          debug?: NonNullable<Json>
          duration_ms?: number | null
          error_message?: string | null
          generated_count?: number
          id?: string
          job_id?: string | null
          model?: string | null
          provider?: string | null
          quality_score?: number | null
          rejected_count?: number
          requested_count?: number
          status?: string
          subject?: string
          subtopic?: string
          syllabus_point_id?: string | null
          topic?: string
          validation_status?: string | null
        }
        Relationships: []
      }
      shared_papers: {
        Row: {
          created_at: string
          hub_attempt_id: string | null
          hub_subject_code: string | null
          id: string
          is_shared: boolean
          owner_id: string
          paper_pdf_name: string | null
          question_file: string | null
          questions: NonNullable<Json>
          scheme_file: string | null
          scheme_pdf_name: string | null
          source_file: string | null
          source_pdf_name: string | null
          subject: string
          title: string
          upload_current: string | null
          upload_error: string | null
          upload_progress: number | null
          upload_state: string | null
          upload_started_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hub_attempt_id?: string | null
          hub_subject_code?: string | null
          id?: string
          is_shared?: boolean
          owner_id: string
          paper_pdf_name?: string | null
          question_file?: string | null
          questions?: NonNullable<Json>
          scheme_file?: string | null
          scheme_pdf_name?: string | null
          source_file?: string | null
          source_pdf_name?: string | null
          subject: string
          title: string
          upload_current?: string | null
          upload_error?: string | null
          upload_progress?: number | null
          upload_state?: string | null
          upload_started_at?: string | null
        }
        Update: {
          created_at?: string
          hub_attempt_id?: string | null
          hub_subject_code?: string | null
          id?: string
          is_shared?: boolean
          owner_id?: string
          paper_pdf_name?: string | null
          question_file?: string | null
          questions?: NonNullable<Json>
          scheme_file?: string | null
          scheme_pdf_name?: string | null
          source_file?: string | null
          source_pdf_name?: string | null
          subject?: string
          title?: string
          upload_current?: string | null
          upload_error?: string | null
          upload_progress?: number | null
          upload_state?: string | null
          upload_started_at?: string | null
        }
        Relationships: []
      }
      student_notes: {
        Row: {
          ai_feedback: Json | null
          created_at: string | null
          id: string
          improved_notes: string | null
          missing_concepts: string[] | null
          note_text: string
          subject_key: string
          subtopic: string
          summary_id: string | null
          topic_id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_feedback?: Json | null
          created_at?: string | null
          id?: string
          improved_notes?: string | null
          missing_concepts?: string[] | null
          note_text: string
          subject_key: string
          subtopic: string
          summary_id?: string | null
          topic_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          ai_feedback?: Json | null
          created_at?: string | null
          id?: string
          improved_notes?: string | null
          missing_concepts?: string[] | null
          note_text?: string
          subject_key?: string
          subtopic?: string
          summary_id?: string | null
          topic_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_notes_summary_id_fkey"
            columns: ["summary_id"]
            isOneToOne: false
            referencedRelation: "zscribe_summaries"
            referencedColumns: ["id"]
          },
        ]
      }
      student_progress: {
        Row: {
          created_at: string
          id: string
          last_studied_at: string | null
          questions_attempted: number
          questions_correct: number
          subject_key: string
          subtopic: string
          summaries_read: number
          topic_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_studied_at?: string | null
          questions_attempted?: number
          questions_correct?: number
          subject_key: string
          subtopic: string
          summaries_read?: number
          topic_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_studied_at?: string | null
          questions_attempted?: number
          questions_correct?: number
          subject_key?: string
          subtopic?: string
          summaries_read?: number
          topic_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_summary_progress: {
        Row: {
          active_recall_attempts: NonNullable<Json>
          checklist_completed: NonNullable<Json>
          completed_at: string | null
          completed_sections: NonNullable<Json>
          id: string
          listen_progress: number
          listened: boolean
          saved_to_notes: boolean
          summary_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_recall_attempts?: NonNullable<Json>
          checklist_completed?: NonNullable<Json>
          completed_at?: string | null
          completed_sections?: NonNullable<Json>
          id?: string
          listen_progress?: number
          listened?: boolean
          saved_to_notes?: boolean
          summary_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_recall_attempts?: NonNullable<Json>
          checklist_completed?: NonNullable<Json>
          completed_at?: string | null
          completed_sections?: NonNullable<Json>
          id?: string
          listen_progress?: number
          listened?: boolean
          saved_to_notes?: boolean
          summary_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_summary_progress_summary_id_fkey"
            columns: ["summary_id"]
            isOneToOne: false
            referencedRelation: "zscribe_summaries"
            referencedColumns: ["id"]
          },
        ]
      }
      study_summaries: {
        Row: {
          content: Json | null
          created_at: string
          id: string
          subject_key: string
          subtopic: string
          summary: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          content?: Json | null
          created_at?: string
          id?: string
          subject_key: string
          subtopic: string
          summary: string
          topic_id: string
        }
        Update: {
          content?: Json | null
          created_at?: string
          id?: string
          subject_key?: string
          subtopic?: string
          summary?: string
          topic_id?: string
        }
        Relationships: []
      }
      study_timetable: {
        Row: {
          color: string
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          notes: string | null
          start_time: string
          subject_key: string
          topic_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          day_of_week: number
          end_time: string
          id?: string
          notes?: string | null
          start_time: string
          subject_key: string
          topic_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          notes?: string | null
          start_time?: string
          subject_key?: string
          topic_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subtopic_videos: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          label: string
          last_verified_at: string | null
          sort_order: number
          source: string
          subject_key: string
          subtopic: string
          title: string
          topic_id: string
          updated_at: string
          youtube_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          last_verified_at?: string | null
          sort_order?: number
          source?: string
          subject_key: string
          subtopic: string
          title: string
          topic_id: string
          updated_at?: string
          youtube_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          last_verified_at?: string | null
          sort_order?: number
          source?: string
          subject_key?: string
          subtopic?: string
          title?: string
          topic_id?: string
          updated_at?: string
          youtube_id?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      syllabus_content_points: {
        Row: {
          code: string
          command_word: string | null
          content_point_text: string
          coverage_target: number
          created_at: string
          id: string
          is_active: boolean
          marks_weight: number | null
          notes: string | null
          objective_text: string | null
          paper: string | null
          prerequisites: Json | null
          priority_score: number
          skill_type: string | null
          sort_order: number
          subject_key: string
          subtopic: string
          syllabus_version_id: string | null
          tier: string | null
          topic_id: string
          updated_at: string
          vocabulary: Json | null
        }
        ComputedFields: never
        Insert: {
          code: string
          command_word?: string | null
          content_point_text: string
          coverage_target?: number
          created_at?: string
          id?: string
          is_active?: boolean
          marks_weight?: number | null
          notes?: string | null
          objective_text?: string | null
          paper?: string | null
          prerequisites?: Json | null
          priority_score?: number
          skill_type?: string | null
          sort_order?: number
          subject_key: string
          subtopic: string
          syllabus_version_id?: string | null
          tier?: string | null
          topic_id: string
          updated_at?: string
          vocabulary?: Json | null
        }
        Update: {
          code?: string
          command_word?: string | null
          content_point_text?: string
          coverage_target?: number
          created_at?: string
          id?: string
          is_active?: boolean
          marks_weight?: number | null
          notes?: string | null
          objective_text?: string | null
          paper?: string | null
          prerequisites?: Json | null
          priority_score?: number
          skill_type?: string | null
          sort_order?: number
          subject_key?: string
          subtopic?: string
          syllabus_version_id?: string | null
          tier?: string | null
          topic_id?: string
          updated_at?: string
          vocabulary?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "syllabus_content_points_syllabus_version_id_fkey"
            columns: ["syllabus_version_id"]
            isOneToOne: false
            referencedRelation: "syllabus_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      syllabus_coverage: {
        Row: {
          approved_count: number
          assessment_objectives: NonNullable<Json>
          assessments_count: number
          command_words_used: NonNullable<Json>
          content_point_id: string
          coverage_score: number
          difficulty_distribution: NonNullable<Json>
          question_types: NonNullable<Json>
          subject: string
          updated_at: string
          visual_types: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          approved_count?: number
          assessment_objectives?: NonNullable<Json>
          assessments_count?: number
          command_words_used?: NonNullable<Json>
          content_point_id: string
          coverage_score?: number
          difficulty_distribution?: NonNullable<Json>
          question_types?: NonNullable<Json>
          subject: string
          updated_at?: string
          visual_types?: NonNullable<Json>
        }
        Update: {
          approved_count?: number
          assessment_objectives?: NonNullable<Json>
          assessments_count?: number
          command_words_used?: NonNullable<Json>
          content_point_id?: string
          coverage_score?: number
          difficulty_distribution?: NonNullable<Json>
          question_types?: NonNullable<Json>
          subject?: string
          updated_at?: string
          visual_types?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "syllabus_coverage_content_point_id_fkey"
            columns: ["content_point_id"]
            isOneToOne: true
            referencedRelation: "question_objective_coverage"
            referencedColumns: ["content_point_id"]
          },
          {
            foreignKeyName: "syllabus_coverage_content_point_id_fkey"
            columns: ["content_point_id"]
            isOneToOne: true
            referencedRelation: "syllabus_content_points"
            referencedColumns: ["id"]
          },
        ]
      }
      syllabus_ingest_chunks: {
        Row: {
          attempts: number
          chunk_index: number
          chunk_level: string
          completed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          last_run_at: string | null
          parent_chunk_id: string | null
          raw_markdown: string
          result: Json | null
          status: string
          subject: string
          subtopic: string | null
          syllabus_version_id: string
          topic_id: string | null
          topic_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          chunk_index: number
          chunk_level: string
          completed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          parent_chunk_id?: string | null
          raw_markdown: string
          result?: Json | null
          status?: string
          subject: string
          subtopic?: string | null
          syllabus_version_id: string
          topic_id?: string | null
          topic_name?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          chunk_index?: number
          chunk_level?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          parent_chunk_id?: string | null
          raw_markdown?: string
          result?: Json | null
          status?: string
          subject?: string
          subtopic?: string | null
          syllabus_version_id?: string
          topic_id?: string | null
          topic_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "syllabus_ingest_chunks_parent_chunk_id_fkey"
            columns: ["parent_chunk_id"]
            isOneToOne: false
            referencedRelation: "syllabus_ingest_chunks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "syllabus_ingest_chunks_syllabus_version_id_fkey"
            columns: ["syllabus_version_id"]
            isOneToOne: false
            referencedRelation: "syllabus_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      syllabus_versions: {
        Row: {
          created_at: string
          exam_year: string | null
          id: string
          ingest_error: string | null
          ingest_status: string
          ingested_at: string | null
          page_count: number | null
          raw_markdown: string
          source_filename: string | null
          subject: string
          subject_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_year?: string | null
          id?: string
          ingest_error?: string | null
          ingest_status?: string
          ingested_at?: string | null
          page_count?: number | null
          raw_markdown: string
          source_filename?: string | null
          subject: string
          subject_code?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          exam_year?: string | null
          id?: string
          ingest_error?: string | null
          ingest_status?: string
          ingested_at?: string | null
          page_count?: number | null
          raw_markdown?: string
          source_filename?: string | null
          subject?: string
          subject_code?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      time_tracking: {
        Row: {
          created_at: string
          duration_seconds: number
          id: string
          subject_key: string
          tracked_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number
          id?: string
          subject_key: string
          tracked_date?: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number
          id?: string
          subject_key?: string
          tracked_date?: string
          user_id?: string
        }
        Relationships: []
      }
      user_passkeys: {
        Row: {
          counter: number
          created_at: string
          credential_id: string
          device_name: string
          id: string
          last_used_at: string | null
          public_key: string
          rp_id: string
          transports: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          counter?: number
          created_at?: string
          credential_id: string
          device_name?: string
          id?: string
          last_used_at?: string | null
          public_key: string
          rp_id: string
          transports?: string[]
          user_id: string
        }
        Update: {
          counter?: number
          created_at?: string
          credential_id?: string
          device_name?: string
          id?: string
          last_used_at?: string | null
          public_key?: string
          rp_id?: string
          transports?: string[]
          user_id?: string
        }
        Relationships: []
      }
      user_permissions: {
        Row: {
          active: boolean
          created_at: string
          granted_by: string | null
          id: string
          permission_key: string
          user_email: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          permission_key: string
          user_email?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          permission_key?: string
          user_email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      webauthn_challenges: {
        Row: {
          challenge: string
          created_at: string
          expires_at: string
          id: string
          ip: string | null
          kind: string
          rp_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          challenge: string
          created_at?: string
          expires_at?: string
          id?: string
          ip?: string | null
          kind: string
          rp_id: string
          user_id?: string | null
        }
        Update: {
          challenge?: string
          created_at?: string
          expires_at?: string
          id?: string
          ip?: string | null
          kind?: string
          rp_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      zscribe_questions: {
        Row: {
          accepted_keywords: NonNullable<Json>
          answer_checking_rules: Json | null
          answer_space_lines: number | null
          answer_space_placeholder: string | null
          answer_space_type: string | null
          approved_by: string | null
          assessment_objective: string | null
          command_word: string | null
          common_mistakes: NonNullable<Json>
          context: string | null
          created_at: string
          created_by: string | null
          diagram_prompt: string | null
          diagram_required: boolean
          diagram_type: string | null
          difficulty: string
          display_order: number | null
          exam_skill_tested: string | null
          explanation: string | null
          formula_reference: string | null
          formula_required: boolean
          generated_by_model: string | null
          generated_by_provider: string | null
          generation_fingerprint: string | null
          generation_run_id: string | null
          hint: string | null
          id: string
          image_alt_text: string | null
          image_url: string | null
          marking_points: NonNullable<Json>
          marks: number
          model_answer: string | null
          published_at: string | null
          question_format: string
          question_parts: NonNullable<Json>
          question_stem: string | null
          question_text: string
          question_title: string | null
          question_type: string
          rejected_phrases: NonNullable<Json>
          say_this_not_that: NonNullable<Json>
          sort_order: number | null
          status: string
          stem_table: Json | null
          stem_visual_image_url: string | null
          stem_visual_svg: string | null
          stem_visual_type: string | null
          student_instructions: string | null
          subject: string
          subtopic: string
          syllabus_content: string | null
          syllabus_content_point_id: string | null
          syllabus_point_id: string | null
          syllabus_skill: string | null
          template_key: string | null
          time_limit_minutes: number | null
          topic: string
          updated_at: string
          validation_errors: Json | null
          validation_status: string | null
          visual_id: string | null
          visual_image_url: string | null
          visual_labels: Json | null
          visual_prompt: string | null
          visual_ready: boolean | null
          visual_svg: string | null
          visual_title: string | null
          visual_type: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_keywords?: NonNullable<Json>
          answer_checking_rules?: Json | null
          answer_space_lines?: number | null
          answer_space_placeholder?: string | null
          answer_space_type?: string | null
          approved_by?: string | null
          assessment_objective?: string | null
          command_word?: string | null
          common_mistakes?: NonNullable<Json>
          context?: string | null
          created_at?: string
          created_by?: string | null
          diagram_prompt?: string | null
          diagram_required?: boolean
          diagram_type?: string | null
          difficulty?: string
          display_order?: number | null
          exam_skill_tested?: string | null
          explanation?: string | null
          formula_reference?: string | null
          formula_required?: boolean
          generated_by_model?: string | null
          generated_by_provider?: string | null
          generation_fingerprint?: string | null
          generation_run_id?: string | null
          hint?: string | null
          id?: string
          image_alt_text?: string | null
          image_url?: string | null
          marking_points?: NonNullable<Json>
          marks?: number
          model_answer?: string | null
          published_at?: string | null
          question_format?: string
          question_parts?: NonNullable<Json>
          question_stem?: string | null
          question_text: string
          question_title?: string | null
          question_type?: string
          rejected_phrases?: NonNullable<Json>
          say_this_not_that?: NonNullable<Json>
          sort_order?: number | null
          status?: string
          stem_table?: Json | null
          stem_visual_image_url?: string | null
          stem_visual_svg?: string | null
          stem_visual_type?: string | null
          student_instructions?: string | null
          subject: string
          subtopic: string
          syllabus_content?: string | null
          syllabus_content_point_id?: string | null
          syllabus_point_id?: string | null
          syllabus_skill?: string | null
          template_key?: string | null
          time_limit_minutes?: number | null
          topic: string
          updated_at?: string
          validation_errors?: Json | null
          validation_status?: string | null
          visual_id?: string | null
          visual_image_url?: string | null
          visual_labels?: Json | null
          visual_prompt?: string | null
          visual_ready?: boolean | null
          visual_svg?: string | null
          visual_title?: string | null
          visual_type?: string | null
        }
        Update: {
          accepted_keywords?: NonNullable<Json>
          answer_checking_rules?: Json | null
          answer_space_lines?: number | null
          answer_space_placeholder?: string | null
          answer_space_type?: string | null
          approved_by?: string | null
          assessment_objective?: string | null
          command_word?: string | null
          common_mistakes?: NonNullable<Json>
          context?: string | null
          created_at?: string
          created_by?: string | null
          diagram_prompt?: string | null
          diagram_required?: boolean
          diagram_type?: string | null
          difficulty?: string
          display_order?: number | null
          exam_skill_tested?: string | null
          explanation?: string | null
          formula_reference?: string | null
          formula_required?: boolean
          generated_by_model?: string | null
          generated_by_provider?: string | null
          generation_fingerprint?: string | null
          generation_run_id?: string | null
          hint?: string | null
          id?: string
          image_alt_text?: string | null
          image_url?: string | null
          marking_points?: NonNullable<Json>
          marks?: number
          model_answer?: string | null
          published_at?: string | null
          question_format?: string
          question_parts?: NonNullable<Json>
          question_stem?: string | null
          question_text?: string
          question_title?: string | null
          question_type?: string
          rejected_phrases?: NonNullable<Json>
          say_this_not_that?: NonNullable<Json>
          sort_order?: number | null
          status?: string
          stem_table?: Json | null
          stem_visual_image_url?: string | null
          stem_visual_svg?: string | null
          stem_visual_type?: string | null
          student_instructions?: string | null
          subject?: string
          subtopic?: string
          syllabus_content?: string | null
          syllabus_content_point_id?: string | null
          syllabus_point_id?: string | null
          syllabus_skill?: string | null
          template_key?: string | null
          time_limit_minutes?: number | null
          topic?: string
          updated_at?: string
          validation_errors?: Json | null
          validation_status?: string | null
          visual_id?: string | null
          visual_image_url?: string | null
          visual_labels?: Json | null
          visual_prompt?: string | null
          visual_ready?: boolean | null
          visual_svg?: string | null
          visual_title?: string | null
          visual_type?: string | null
        }
        Relationships: []
      }
      zscribe_summaries: {
        Row: {
          active_recall: NonNullable<Json>
          approved_by: string | null
          big_idea: string | null
          career_connections: NonNullable<Json>
          common_mistakes: NonNullable<Json>
          created_at: string
          created_by: string | null
          custom_sections: Json | null
          difficulty_level: string | null
          equations: NonNullable<Json>
          exam_keywords: NonNullable<Json>
          exam_tips: NonNullable<Json>
          formulas: NonNullable<Json>
          generated_by_model: string | null
          generated_by_provider: string | null
          hook: string | null
          id: string
          key_definitions: NonNullable<Json>
          listen_script: string | null
          memory_tricks: NonNullable<Json>
          mini_practice: NonNullable<Json>
          must_know_points: NonNullable<Json>
          pros_cons: NonNullable<Json>
          quick_recap: NonNullable<Json>
          quick_revision_checklist: NonNullable<Json>
          read_time_minutes: number | null
          real_life_uses: NonNullable<Json>
          say_this_not_that: NonNullable<Json>
          short_summary: string
          simple_explanation: NonNullable<Json>
          status: string
          subject: string
          subtopic: string
          syllabus_alignment_notes: string | null
          title: string
          topic: string
          updated_at: string
          worked_examples: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          active_recall?: NonNullable<Json>
          approved_by?: string | null
          big_idea?: string | null
          career_connections?: NonNullable<Json>
          common_mistakes?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          custom_sections?: Json | null
          difficulty_level?: string | null
          equations?: NonNullable<Json>
          exam_keywords?: NonNullable<Json>
          exam_tips?: NonNullable<Json>
          formulas?: NonNullable<Json>
          generated_by_model?: string | null
          generated_by_provider?: string | null
          hook?: string | null
          id?: string
          key_definitions?: NonNullable<Json>
          listen_script?: string | null
          memory_tricks?: NonNullable<Json>
          mini_practice?: NonNullable<Json>
          must_know_points?: NonNullable<Json>
          pros_cons?: NonNullable<Json>
          quick_recap?: NonNullable<Json>
          quick_revision_checklist?: NonNullable<Json>
          read_time_minutes?: number | null
          real_life_uses?: NonNullable<Json>
          say_this_not_that?: NonNullable<Json>
          short_summary: string
          simple_explanation?: NonNullable<Json>
          status?: string
          subject: string
          subtopic: string
          syllabus_alignment_notes?: string | null
          title: string
          topic: string
          updated_at?: string
          worked_examples?: NonNullable<Json>
        }
        Update: {
          active_recall?: NonNullable<Json>
          approved_by?: string | null
          big_idea?: string | null
          career_connections?: NonNullable<Json>
          common_mistakes?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          custom_sections?: Json | null
          difficulty_level?: string | null
          equations?: NonNullable<Json>
          exam_keywords?: NonNullable<Json>
          exam_tips?: NonNullable<Json>
          formulas?: NonNullable<Json>
          generated_by_model?: string | null
          generated_by_provider?: string | null
          hook?: string | null
          id?: string
          key_definitions?: NonNullable<Json>
          listen_script?: string | null
          memory_tricks?: NonNullable<Json>
          mini_practice?: NonNullable<Json>
          must_know_points?: NonNullable<Json>
          pros_cons?: NonNullable<Json>
          quick_recap?: NonNullable<Json>
          quick_revision_checklist?: NonNullable<Json>
          read_time_minutes?: number | null
          real_life_uses?: NonNullable<Json>
          say_this_not_that?: NonNullable<Json>
          short_summary?: string
          simple_explanation?: NonNullable<Json>
          status?: string
          subject?: string
          subtopic?: string
          syllabus_alignment_notes?: string | null
          title?: string
          topic?: string
          updated_at?: string
          worked_examples?: NonNullable<Json>
        }
        Relationships: []
      }
      zscribe_visuals: {
        Row: {
          animation_code: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          description: string | null
          generated_by_provider: string | null
          id: string
          image_url: string | null
          labels: NonNullable<Json>
          sort_order: number
          status: string
          subject: string
          subtopic: string
          summary_id: string | null
          svg_code: string | null
          title: string
          topic: string
          updated_at: string
          visual_type: string
        }
        ComputedFields: never
        Insert: {
          animation_code?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          generated_by_provider?: string | null
          id?: string
          image_url?: string | null
          labels?: NonNullable<Json>
          sort_order?: number
          status?: string
          subject: string
          subtopic: string
          summary_id?: string | null
          svg_code?: string | null
          title: string
          topic: string
          updated_at?: string
          visual_type?: string
        }
        Update: {
          animation_code?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          generated_by_provider?: string | null
          id?: string
          image_url?: string | null
          labels?: NonNullable<Json>
          sort_order?: number
          status?: string
          subject?: string
          subtopic?: string
          summary_id?: string | null
          svg_code?: string | null
          title?: string
          topic?: string
          updated_at?: string
          visual_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "zscribe_visuals_summary_id_fkey"
            columns: ["summary_id"]
            isOneToOne: false
            referencedRelation: "zscribe_summaries"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      question_objective_coverage: {
        Row: {
          approved_count: number | null
          assessments_count: number | null
          content_point_id: string | null
          questions_count: number | null
          reserved_count: number | null
          subject_key: string | null
          subtopic: string | null
          target_count: number | null
          topic_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      accept_buddy_invite: { Args: { p_code: string }; Returns: Json }
      auto_flag_assessments: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_assessment_job: {
        Args: { p_subject?: string; p_topic?: string }
        Returns: {
          attempts: number
          claimed_at: string | null
          claimed_by: string | null
          completed_at: string | null
          content_point_id: string
          created_at: string
          difficulty_mix: Json | null
          id: string
          job_kind: string
          last_error: string | null
          last_run_at: string | null
          payload: NonNullable<Json>
          priority: number
          quality_score: number | null
          stage: string
          status: string
          subject: string
          subtopic: string | null
          target_count: number
          topic: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "question_generation_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_question_jobs: {
        Args: { p_limit?: number; p_worker?: string }
        Returns: {
          attempts: number
          claimed_at: string | null
          claimed_by: string | null
          completed_at: string | null
          content_point_id: string
          created_at: string
          difficulty_mix: Json | null
          id: string
          job_kind: string
          last_error: string | null
          last_run_at: string | null
          payload: NonNullable<Json>
          priority: number
          quality_score: number | null
          stage: string
          status: string
          subject: string
          subtopic: string | null
          target_count: number
          topic: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "question_generation_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      compute_ai_mode: { Args: Record<PropertyKey, never>; Returns: string }
      consume_ai_quota: {
        Args: { p_task_type: string; p_user_id: string }
        Returns: Json
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_assessment_jobs: {
        Args: { p_limit?: number; p_subject?: string; p_topic?: string }
        Returns: number
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      enqueue_question_jobs: {
        Args: { p_limit?: number; p_subject?: string }
        Returns: number
      }
      get_activity_series: {
        Args: { p_days?: number }
        Returns: {
          correct: number
          day: string
          minutes: number
          questions: number
        }[]
      }
      get_buddy_profiles: {
        Args: { p_user_ids: string[] }
        Returns: {
          handle: string
          id: string
          school_name: string
        }[]
      }
      get_coverage_heatmap: {
        Args: { p_subject?: string }
        Returns: {
          approved_count: number
          assessments_count: number
          avg_coverage: number
          avg_qa_score: number
          avg_success_rate: number
          objectives_count: number
          subject: string
          subtopic: string
          topic_id: string
        }[]
      }
      get_engine_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_examiner_report: { Args: { p_subject?: string }; Returns: Json }
      get_next_best_assessments: {
        Args: { p_limit?: number; p_subject?: string; p_user_id: string }
        Returns: {
          assessment_id: string
          difficulty: string
          reason: string
          subject: string
          subtopic: string
          title: string
          topic: string
          total_marks: number
          user_mastery: number
        }[]
      }
      get_pilot_stats: { Args: { school: string }; Returns: Json }
      get_progress_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      get_question_heatmap: { Args: { p_subject?: string }; Returns: Json }
      get_student_mastery: {
        Args: { p_subject?: string; p_user_id: string }
        Returns: {
          attempts: number
          avg_percent: number
          last_attempt_at: string
          mastery: number
          subject: string
          subtopic: string
          topic: string
        }[]
      }
      get_subject_progress: {
        Args: Record<PropertyKey, never>
        Returns: {
          accuracy: number
          accuracy_previous: number
          accuracy_recent: number
          last_studied_at: string
          minutes_studied: number
          questions_attempted: number
          questions_correct: number
          subject_key: string
          subtopics_covered: number
          summaries_read: number
        }[]
      }
      get_weekly_leaderboard: {
        Args: { school: string; scope: string }
        Returns: {
          accuracy: number
          correct: number
          handle: string
          questions: number
          school_name: string
          user_id: string
          xp: number
        }[]
      }
      has_permission: {
        Args: { _permission: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_owner_account: { Args: { _user_id: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      mark_summary_read: {
        Args: {
          p_subject_key: string
          p_subtopic: string
          p_topic_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      record_assessment_attempt: {
        Args: {
          p_assessment_id: string
          p_awarded: number
          p_max: number
          p_part_scores: Json
          p_percent: number
        }
        Returns: undefined
      }
      record_provider_failure: {
        Args: {
          p_balance_issue?: boolean
          p_error: string
          p_provider: string
          p_rate_limited?: boolean
        }
        Returns: undefined
      }
      record_provider_success: {
        Args: { p_provider: string }
        Returns: undefined
      }
      refresh_syllabus_coverage: {
        Args: { p_content_point_id: string }
        Returns: undefined
      }
      upsert_student_progress: {
        Args: {
          p_correct: boolean
          p_subject_key: string
          p_subtopic: string
          p_topic_id: string
          p_user_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "moderator"
        | "user"
        | "super_admin"
        | "content_editor"
        | "summary_editor"
        | "question_editor"
        | "quote_editor"
        | "visuals_editor"
        | "teacher"
        | "student"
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
      app_role: [
        "admin",
        "moderator",
        "user",
        "super_admin",
        "content_editor",
        "summary_editor",
        "question_editor",
        "quote_editor",
        "visuals_editor",
        "teacher",
        "student",
      ],
    },
  },
} as const
