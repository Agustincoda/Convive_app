
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "arrepentimientos": {
                  Row: {
                    "atendido_en": string | null,"codigo": string,"mail": string,"pago_id": string | null,"pedido_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atendido_en"?: string | null,"codigo": string,"mail": string,"pago_id"?: string | null,"pedido_en"?: string
                  }
                  Update: {
                    "atendido_en"?: string | null,"codigo"?: string,"mail"?: string,"pago_id"?: string | null,"pedido_en"?: string
                  }
                  Relationships: [
                    
                  ]
                },"compras": {
                  Row: {
                    "aprobada_en": string | null,"creada_en": string,"devuelta_en": string | null,"estado": Database["public"]['Enums']["estado_compra"],"id": string,"monto_centavos": number,"pago_id": string | null,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aprobada_en"?: string | null,"creada_en"?: string,"devuelta_en"?: string | null,"estado"?: Database["public"]['Enums']["estado_compra"],"id"?: string,"monto_centavos": number,"pago_id"?: string | null,"usuario_id"?: string | null
                  }
                  Update: {
                    "aprobada_en"?: string | null,"creada_en"?: string,"devuelta_en"?: string | null,"estado"?: Database["public"]['Enums']["estado_compra"],"id"?: string,"monto_centavos"?: number,"pago_id"?: string | null,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "compras_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"gastos": {
                  Row: {
                    "cargado_por": string,"categoria": string,"descripcion": string,"fecha": string,"grupo_id": string,"id": string,"modo": Database["public"]['Enums']["modo_reparto"],"monto_centavos": number,"pagado_por": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cargado_por": string,"categoria": string,"descripcion": string,"fecha"?: string,"grupo_id": string,"id"?: string,"modo": Database["public"]['Enums']["modo_reparto"],"monto_centavos": number,"pagado_por": string
                  }
                  Update: {
                    "cargado_por"?: string,"categoria"?: string,"descripcion"?: string,"fecha"?: string,"grupo_id"?: string,"id"?: string,"modo"?: Database["public"]['Enums']["modo_reparto"],"monto_centavos"?: number,"pagado_por"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gastos_grupo_id_cargado_por_fkey"
      columns: ["grupo_id","cargado_por"]
isOneToOne: false
      referencedRelation: "integrantes"
      referencedColumns: ["grupo_id","usuario_id"]
    },{
      foreignKeyName: "gastos_grupo_id_fkey"
      columns: ["grupo_id"]
isOneToOne: false
      referencedRelation: "grupos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_grupo_id_pagado_por_fkey"
      columns: ["grupo_id","pagado_por"]
isOneToOne: false
      referencedRelation: "integrantes"
      referencedColumns: ["grupo_id","usuario_id"]
    }
                  ]
                },"grupos": {
                  Row: {
                    "anfitrion": string | null,"codigo": string,"creado_en": string,"creado_por": string | null,"id": string,"nombre": string,"tipo": Database["public"]['Enums']["tipo_grupo"]
                  }
                  ComputedFields: never
                  Insert: {
                    "anfitrion"?: string | null,"codigo": string,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"nombre": string,"tipo": Database["public"]['Enums']["tipo_grupo"]
                  }
                  Update: {
                    "anfitrion"?: string | null,"codigo"?: string,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"nombre"?: string,"tipo"?: Database["public"]['Enums']["tipo_grupo"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "grupos_anfitrion_fkey"
      columns: ["anfitrion"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "grupos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"integrantes": {
                  Row: {
                    "grupo_id": string,"salio_en": string | null,"se_unio_en": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "grupo_id": string,"salio_en"?: string | null,"se_unio_en"?: string,"usuario_id": string
                  }
                  Update: {
                    "grupo_id"?: string,"salio_en"?: string | null,"se_unio_en"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "integrantes_grupo_id_fkey"
      columns: ["grupo_id"]
isOneToOne: false
      referencedRelation: "grupos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "integrantes_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"partes": {
                  Row: {
                    "avisada_en": string | null,"confirmada_en": string | null,"estado": Database["public"]['Enums']["estado_parte"],"gasto_id": string,"grupo_id": string,"monto_centavos": number,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avisada_en"?: string | null,"confirmada_en"?: string | null,"estado"?: Database["public"]['Enums']["estado_parte"],"gasto_id": string,"grupo_id": string,"monto_centavos": number,"usuario_id": string
                  }
                  Update: {
                    "avisada_en"?: string | null,"confirmada_en"?: string | null,"estado"?: Database["public"]['Enums']["estado_parte"],"gasto_id"?: string,"grupo_id"?: string,"monto_centavos"?: number,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "partes_gasto_id_grupo_id_fkey"
      columns: ["gasto_id","grupo_id"]
isOneToOne: false
      referencedRelation: "gastos"
      referencedColumns: ["id","grupo_id"]
    },{
      foreignKeyName: "partes_grupo_id_usuario_id_fkey"
      columns: ["grupo_id","usuario_id"]
isOneToOne: false
      referencedRelation: "integrantes"
      referencedColumns: ["grupo_id","usuario_id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "alias": string,"borrado_en": string | null,"creado_en": string,"id": string,"ingreso_centavos": number | null,"moneda": Database["public"]['Enums']["moneda"],"nombre": string,"plan": Database["public"]['Enums']["plan"],"tutorial_visto": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "alias"?: string,"borrado_en"?: string | null,"creado_en"?: string,"id": string,"ingreso_centavos"?: number | null,"moneda"?: Database["public"]['Enums']["moneda"],"nombre": string,"plan"?: Database["public"]['Enums']["plan"],"tutorial_visto"?: boolean
                  }
                  Update: {
                    "alias"?: string,"borrado_en"?: string | null,"creado_en"?: string,"id"?: string,"ingreso_centavos"?: number | null,"moneda"?: Database["public"]['Enums']["moneda"],"nombre"?: string,"plan"?: Database["public"]['Enums']["plan"],"tutorial_visto"?: boolean
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "aprobar_compra":
{ Args: { "p_compra": string,"p_monto": number,"p_pago": string }; Returns: string
                           },
"avisar_pago":
{ Args: { "p_gasto": string }; Returns: undefined
                           },
"borrar_gasto":
{ Args: { "p_gasto": string }; Returns: undefined
                           },
"borrar_grupo":
{ Args: { "p_grupo": string }; Returns: undefined
                           },
"borrar_mi_cuenta":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"cargar_gasto":
{ Args: { "p_categoria": string,"p_descripcion": string,"p_grupo": string,"p_modo": Database["public"]['Enums']["modo_reparto"],"p_monto": number,"p_pagado_por": string,"p_partes": Json }; Returns: string
                           },
"confirmar_pago":
{ Args: { "p_de": string,"p_gasto": string }; Returns: undefined
                           },
"crear_compra":
{ Args: { "p_monto": number,"p_usuario": string }; Returns: string
                           },
"crear_grupo":
{ Args: { "p_nombre": string,"p_tipo": Database["public"]['Enums']["tipo_grupo"] }; Returns: string
                           },
"devolver_compra":
{ Args: { "p_pago": string }; Returns: string
                           },
"es_integrante":
{ Args: { "p_grupo": string }; Returns: boolean
                           },
"gastos_ocultos":
{ Args: Record<PropertyKey, never>; Returns: {
              "gasto_id": string,"grupo_id": string
            }[]
                           },
"integrantes_de_mis_grupos":
{ Args: Record<PropertyKey, never>; Returns: {
              "activo": boolean,"alias": string,"grupo_id": string,"nombre": string,"porcentaje": number,"tiene_ingreso": boolean,"usuario_id": string
            }[]
                           },
"limpiar_codigo":
{ Args: { "p_codigo": string }; Returns: string
                           },
"nuevo_codigo":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"parte_para_responder":
{ Args: { "p_de": string,"p_gasto": string }; Returns: Database["public"]['Enums']["estado_parte"]
                           },
"pedir_arrepentimiento":
{ Args: { "p_mail": string,"p_pago"?: string }; Returns: string
                           },
"rechazar_pago":
{ Args: { "p_de": string,"p_gasto": string }; Returns: undefined
                           },
"reparto_coincide":
{ Args: { "p_modo": Database["public"]['Enums']["modo_reparto"],"p_monto": number,"p_partes": Json }; Returns: boolean
                           },
"saldados_ocultos":
{ Args: Record<PropertyKey, never>; Returns: {
              "cantidad": number,"grupo_id": string
            }[]
                           },
"salir_de_grupo":
{ Args: { "p_grupo": string }; Returns: undefined
                           },
"siguiente_anfitrion":
{ Args: { "p_grupo": string }; Returns: string
                           },
"unirse_a_grupo":
{ Args: { "p_codigo": string }; Returns: string
                           },
"ver_invitacion":
{ Args: { "p_codigo": string }; Returns: {
              "grupo_id": string,"invita": string,"nombre": string,"tipo": Database["public"]['Enums']["tipo_grupo"]
            }[]
                           }
          }
          Enums: {
            "estado_compra": "pendiente"|"aprobada"|"repetida"|"devuelta","estado_parte": "pendiente"|"avisada"|"confirmada","modo_reparto": "proporcional"|"igualitario"|"manual","moneda": "ARS"|"USD","plan": "gratis"|"premium","tipo_grupo": "pareja"|"grupo"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "estado_compra": ["pendiente", "aprobada", "repetida", "devuelta"],"estado_parte": ["pendiente", "avisada", "confirmada"],"modo_reparto": ["proporcional", "igualitario", "manual"],"moneda": ["ARS", "USD"],"plan": ["gratis", "premium"],"tipo_grupo": ["pareja", "grupo"]
          }
        }
} as const
